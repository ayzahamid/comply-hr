require "rails_helper"

RSpec.describe "Authentication API", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:user) { create(:user) }
  let(:credentials) { { email_address: user.email_address, password: user.password } }

  before { Rails.cache.clear }

  it "returns an uncached CSRF token and rejects missing or wrong-origin tokens" do
    expect(token).to be_present
    expect(response.headers["Cache-Control"]).to include("no-store")

    post "/api/v1/session", params: credentials, as: :json
    expect(response).to have_http_status(:forbidden)
    expect(response.parsed_body.dig("error", "code")).to eq("csrf_invalid")

    post "/api/v1/session", params: credentials, headers: {
      "X-CSRF-Token" => token, "Origin" => "https://other.example.test"
    }, as: :json
    expect(response).to have_http_status(:forbidden)
    expect(user.sessions).to be_empty
  end

  it "returns JSON 401 for an unauthenticated current-user request" do
    get "/api/v1/me"
    expect(response).to have_http_status(:unauthorized)
    expect(response.parsed_body.dig("error", "code")).to eq("unauthenticated")
  end

  it "signs in, rotates CSRF state and exposes only explicit identity fields" do
    user.organization.update!(reporting_currency: "JPY")
    old_token = token
    sign_in(csrf: old_token)
    expect(response).to have_http_status(:created)
    expect(Array(response.headers["Set-Cookie"]).join).to match(/session_id=.*HttpOnly.*SameSite=Lax/i)
    data = response.parsed_body.fetch("data")
    expect(data.keys).to contain_exactly(
      "id", "first_name", "last_name", "email_address", "account_scope", "organization", "role", "permissions",
      "platform_permissions", "impersonation"
    )
    expect(data.fetch("organization")).to eq("id" => user.organization_id, "name" => user.organization.name,
      "reporting_currency" => "JPY")
    expect(data).to include("role" => nil, "permissions" => [], "impersonation" => nil)

    get "/api/v1/me"
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body.fetch("data")).to eq(data)

    delete "/api/v1/session", headers: { "X-CSRF-Token" => old_token }, as: :json
    expect(response).to have_http_status(:forbidden)
  end

  it "returns indistinguishable credential errors for a wrong password or unknown email" do
    sign_in(details: credentials.merge(password: "incorrect password"))
    invalid = response.parsed_body.fetch("error").except("request_id")
    expect(response).to have_http_status(:unauthorized)
    sign_in(details: credentials.merge(email_address: "unknown@example.test"))
    expect(response).to have_http_status(:unauthorized)
    expect(response.parsed_body.fetch("error").except("request_id")).to eq(invalid)
    expect(user.sessions).to be_empty
  end

  it "recomputes effective grants on the existing signed-in session" do
    Roles::ProvisionDefaultsService.call(organization: user.organization)
    role = user.organization.roles.find_by!(system_key: "hr_generalist")
    user.update!(role: role)
    sign_in
    data = response.parsed_body.fetch("data")
    expect(data.fetch("role")).to eq("id" => role.id, "name" => role.name)
    expect(data.fetch("permissions")).to include("compensation.read")

    user.permission_overrides.create!(permission: Permission.find_by!(key: "compensation.read"), effect: "deny")
    get "/api/v1/me"
    expect(response.parsed_body.fetch("data").fetch("permissions")).not_to include(
      "compensation.read", "employees.create", "analytics.compensation.read"
    )
  end

  it "identifies a platform session without a tenant role or grants" do
    platform_user = create(:user, :platform)
    sign_in(details: { email_address: platform_user.email_address, password: platform_user.password })

    expect(response).to have_http_status(:created)
    expect(response.parsed_body.fetch("data")).to include(
      "account_scope" => "platform", "organization" => nil, "role" => nil, "permissions" => []
    )
  end

  it "rejects missing or non-string credentials" do
    sign_in(details: { email_address: [ user.email_address ] })
    expect(response).to have_http_status(:unprocessable_content)
  end

  it "keeps malformed credential bodies out of Rails debug logs" do
    output = StringIO.new
    logger = ActiveSupport::Logger.new(output)
    logger.level = Logger::DEBUG
    Rails.logger.broadcast_to(logger)

    post "/api/v1/session.json", params: '{"password":"synthetic-private-marker"', headers: {
      "CONTENT_TYPE" => "application/json", "X-CSRF-Token" => token
    }
    expect(response).to have_http_status(:bad_request)
    expect(output.string).not_to include("synthetic-private-marker")
  ensure
    Rails.logger.stop_broadcasting_to(logger)
  end

  it "logs out and rejects reuse of the earlier session cookie" do
    sign_in
    prior_cookie = cookies[:session_id]
    delete "/api/v1/session", headers: { "X-CSRF-Token" => token }, as: :json
    expect(response).to have_http_status(:no_content)
    expect(user.sessions.sole.revoked_at).to be_present
    cookies[:session_id] = prior_cookie
    get "/api/v1/me"
    expect(response).to have_http_status(:unauthorized)
  end

  it "rotates the server-side session on a subsequent login" do
    sign_in
    first = user.sessions.sole
    prior_cookie = cookies[:session_id]
    sign_in
    expect(response).to have_http_status(:created)
    expect(cookies[:session_id]).not_to eq(prior_cookie)
    expect(first.reload.revoked_at).to be_present
  end

  it "rejects a browser session when the server-side expiration is reached" do
    sign_in
    user.sessions.sole.update!(expires_at: 1.second.ago)
    get "/api/v1/me"
    expect(response).to have_http_status(:unauthorized)
    expect(response.headers["Cache-Control"]).to include("no-store")
  end

  it "rejects a browser session after its organization is suspended" do
    sign_in
    Organizations::SuspendService.call(organization_id: user.organization_id)
    get "/api/v1/me"
    expect(response).to have_http_status(:unauthorized)
  end

  it "rate limits a normalized account and resets the limit after its window" do
    freeze_time do
      10.times { sign_in(details: credentials.merge(password: "incorrect password")) }
      sign_in(details: credentials.merge(email_address: " #{user.email_address.upcase} "))
      expect(response).to have_http_status(:too_many_requests)
      expect(response.parsed_body.dig("error", "code")).to eq("rate_limited")
    end
    travel 3.minutes + 1.second do
      sign_in
      expect(response).to have_http_status(:created)
    end
  end

  def token
    get "/api/v1/csrf"
    response.parsed_body.fetch("data").fetch("csrf_token")
  end

  def sign_in(csrf: token, details: credentials)
    post "/api/v1/session", params: details, headers: { "X-CSRF-Token" => csrf }, as: :json
  end
end
