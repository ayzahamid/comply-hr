require "rails_helper"

RSpec.describe "Platform organization administration", type: :request do
  include ActiveJob::TestHelper

  let(:reviewer) { create(:user, :platform) }
  let(:organization) { create(:organization, name: "Beacon Division", status: "pending") }
  let(:admin) do
    Roles::ProvisionDefaultsService.call(organization: organization)
    member = create(:user, organization: organization, role: organization.roles.find_by!(system_key: Role::ADMIN_KEY))
    organization.update!(initial_admin: member)
    member
  end

  before { Rails.cache.clear }

  it "exposes only platform grants for a verified platform administrator" do
    sign_in(reviewer)
    get "/api/v1/me"
    expect(data).to include("account_scope" => "platform", "permissions" => [])
    expect(data.fetch("platform_permissions")).to include("platform.organizations.read", "platform.organizations.review")
  end

  it "returns 401 without a session and 403 for tenant accounts, including their administrators" do
    get "/api/v1/platform/organizations"
    expect(response).to have_http_status(:unauthorized)
    tenant = create(:organization, status: "active")
    Roles::ProvisionDefaultsService.call(organization: tenant)
    sign_in(create(:user, organization: tenant, role: tenant.roles.find_by!(system_key: Role::ADMIN_KEY)))
    get "/api/v1/platform/organizations"
    expect(response).to have_http_status(:forbidden)
    write(:post, path("approve"))
    expect(response).to have_http_status(:forbidden)
    expect(organization.reload.status).to eq("pending")
  end

  it "searches and paginates with status, and includes initial administrator identity only on details" do
    admin
    other = create(:organization, name: "Beacon Office", status: "pending")
    create(:organization, name: "Beacon Active", status: "active")
    sign_in(reviewer)
    get "/api/v1/platform/organizations", params: { q: "beacon", status: "pending", page: 2, per_page: 1 }
    expect(data.pluck("id")).to eq([ organization.id ])
    expect(data.first).not_to have_key("initial_admin")
    expect(response.parsed_body.fetch("meta")).to include("total_count" => 2, "total_pages" => 2)
    get "/api/v1/platform/organizations", params: { q: "%" }
    expect(data).to be_empty
    get path
    expect(data).to include("approval_ready" => true, "initial_admin" => {
      "first_name" => admin.first_name, "last_name" => admin.last_name, "email_address" => admin.email_address, "verified" => true
    })
    expect(response.body).not_to include("password_digest", "salary")
    get "/api/v1/platform/organizations/#{other.id}"
    expect(data).to include("approval_ready" => false, "initial_admin" => nil)
  end

  it "keeps free-text search out of request and SQL debug logs" do
    sign_in(reviewer)
    output = StringIO.new
    logger = ActiveSupport::Logger.new(output)
    logger.level = Logger::DEBUG
    Rails.logger.broadcast_to(logger)

    get "/api/v1/platform/organizations", params: { q: "synthetic-private-search" }
    expect(response).to have_http_status(:ok)
    expect(output.string).not_to include("synthetic-private-search")
  ensure
    Rails.logger.stop_broadcasting_to(logger) if logger
  end

  it "requires a verified initial admin, authorizes approval, and schedules its audited notice" do
    admin.update!(status: "pending_verification", verified_at: nil)
    sign_in(reviewer)

    expect { write(:post, path("approve")) }.not_to have_enqueued_mail
    expect(response).to have_http_status(:conflict)
    expect(error_code).to eq("approval_not_ready")
    expect(AuditLog.for_organization(organization)).to be_empty
    expect(organization.reload.status).to eq("pending")

    admin.update!(status: "active", verified_at: Time.current)
    post path("approve"), as: :json
    expect(error_code).to eq("csrf_invalid")
    perform_enqueued_jobs { write(:post, path("approve")) }
    expect(response).to have_http_status(:ok)
    expect(data.fetch("status")).to eq("active")
    expect(AuditLog.for_organization(organization).sole).to have_attributes(
      action: "organizations.approved", actor_id: reviewer.id, metadata: { "before" => "pending", "after" => "active" }
    )
    expect(ActionMailer::Base.deliveries.last.subject).to eq("Your organization was approved")
  end

  it "records categorical rejection reasons and sends a rejection notice without verification" do
    admin.update!(status: "pending_verification", verified_at: nil)
    sign_in(reviewer)
    write(:post, path("reject"), reason_code: "untrusted free text")
    expect(response).to have_http_status(:unprocessable_content)
    perform_enqueued_jobs { write(:post, path("reject"), reason_code: "insufficient_information") }
    expect(data.fetch("status")).to eq("rejected")
    expect(AuditLog.for_organization(organization).sole.metadata).to include("reason_code" => "insufficient_information")
    expect(ActionMailer::Base.deliveries.last.subject).to eq("Your organization registration was declined")
    expect { write(:post, path("approve")) }.not_to have_enqueued_mail
    expect(error_code).to eq("invalid_transition")
  end

  it "revokes tenant sessions on suspension and requires a fresh sign-in after reactivation" do
    admin
    organization.update!(status: "active")
    tenant_session = admin.sessions.create!(expires_at: 1.hour.from_now)
    sign_in(reviewer)
    write(:post, path("suspend"), reason_code: "security_review")
    expect(data.fetch("status")).to eq("suspended")
    expect(tenant_session.reload.revoked_at).to be_present
    write(:post, path("reactivate"))
    expect(data.fetch("status")).to eq("active")
    expect(Authentication::ResolveSessionService.call(session_id: tenant_session.id)).to be_nil
    expect(Authentication::LoginService.call(email_address: admin.email_address, password: admin.password)).to be_present
    events = AuditLog.for_organization(organization).order(:id)
    expect(events.map { |event| [ event.action, event.actor_id, event.metadata ] }).to eq([
      [ "organizations.suspended", reviewer.id, { "before" => "active", "after" => "suspended", "reason_code" => "security_review" } ],
      [ "organizations.reactivated", reviewer.id, { "before" => "suspended", "after" => "active" } ]
    ])
  end

  it "rolls back suspension and revocation when the lifecycle audit event cannot be persisted" do
    admin
    organization.update!(status: "active")
    tenant_session = admin.sessions.create!(expires_at: 1.hour.from_now)
    sign_in(reviewer)
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))

    expect { write(:post, path("suspend"), reason_code: "security_review") }.not_to have_enqueued_mail
    expect(response).to have_http_status(:service_unavailable)
    expect(organization.reload.status).to eq("active")
    expect(tenant_session.reload.revoked_at).to be_nil
  end

  def path(action = nil)
    [ "/api/v1/platform/organizations/#{organization.id}", action ].compact.join("/")
  end

  def sign_in(user)
    write(:post, "/api/v1/session", email_address: user.email_address, password: user.password)
    expect(response).to have_http_status(:created)
  end

  def write(method, url, payload = {})
    get "/api/v1/csrf"
    public_send(method, url, params: payload, as: :json, headers: { "X-CSRF-Token" => data.fetch("csrf_token") })
  end

  def data
    response.parsed_body.fetch("data")
  end

  def error_code
    response.parsed_body.dig("error", "code")
  end
end
