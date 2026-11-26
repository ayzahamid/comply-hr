require "rails_helper"

RSpec.describe "Password recovery API", type: :request do
  include ActiveJob::TestHelper
  include ActiveSupport::Testing::TimeHelpers

  let(:user) { create(:user) }
  let(:new_password) { "synthetic-new-password" }

  before { Rails.cache.clear }

  it "uses generic request acknowledgments and sends a signed fragment link only to the account owner" do
    write(:post, "/password_resets", email_address: "missing@reset.example.test")
    expect(response).to have_http_status(:accepted)
    missing = response.parsed_body
    expect(ActionMailer::Base.deliveries).to be_empty
    perform_enqueued_jobs { write(:post, "/password_resets", email_address: user.email_address) }
    expect(response).to have_http_status(:accepted)
    expect(response.parsed_body).to eq(missing)
    mail = ActionMailer::Base.deliveries.sole
    expect(mail.to).to eq([ user.email_address ])
    expect(mail.text_part.decoded).to include("/reset-password#token=")
    expect(response.body).not_to include("token")
  end

  it "limits requests by normalized email whether an account exists or not" do
    4.times do
      write(:post, "/password_resets", email_address: user.email_address.upcase)
      expect(response).to have_http_status(:accepted)
    end
    expect { write(:post, "/password_resets", email_address: " #{user.email_address} ") }.not_to have_enqueued_mail
    expect(response).to have_http_status(:too_many_requests)
  end

  it "replaces the credential, invalidates every existing session and makes prior links unusable" do
    token = user.password_reset_token
    travel 1.second do
      another_token = user.password_reset_token
      2.times { user.sessions.create!(expires_at: 2.hours.from_now) }
      write(:patch, "/password_reset", token: token, password: new_password, password_confirmation: new_password)
      expect(response).to have_http_status(:no_content)
      expect(user.sessions.pluck(:revoked_at)).to all(be_present)
      expect(user.reload.authenticate(new_password)).to eq(user)
      expect(user.authenticate("synthetic-password-04")).to be(false)
      expect(User.find_by_password_reset_token(another_token)).to be_nil
      expect(AuditLog.where(action: "users.password_reset").sole).to have_attributes(actor_id: user.id, metadata: {})
      get "/api/v1/me"
      expect(response).to have_http_status(:unauthorized)

      write(:patch, "/password_reset", token: token, password: new_password, password_confirmation: new_password)
      expect(error_code).to eq("token_invalid")
      expect(AuditLog.where(action: "users.password_reset").count).to eq(1)
    end
  end

  it "rejects expired and invalid tokens and leaves the credential unchanged for invalid inputs" do
    token = user.password_reset_token
    travel 16.minutes do
      write(:patch, "/password_reset", token: token, password: new_password, password_confirmation: new_password)
      expect(error_code).to eq("token_invalid")
    end
    write(:patch, "/password_reset", token: "invalid", password: new_password, password_confirmation: new_password)
    expect(error_code).to eq("token_invalid")
    write(:patch, "/password_reset", token: token, password: new_password, password_confirmation: "wrong")
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body.dig("error", "fields")).to have_key("password_confirmation")
    expect(User.find_by_password_reset_token(token)).to eq(user)
  end

  it "does not verify the account or change a suspended organization's eligibility" do
    suspended = create(:organization, status: "suspended")
    pending = create(:user, organization: suspended, status: "pending_verification", verified_at: nil)
    write(:patch, "/password_reset", token: pending.password_reset_token, password: new_password, password_confirmation: new_password)
    expect(response).to have_http_status(:no_content)
    expect(pending.reload).to be_pending_verification
    expect(pending.verified_at).to be_nil
    expect(suspended.reload.status).to eq("suspended")
    expect(Authentication::LoginService.call(email_address: pending.email_address, password: new_password)).to be_nil
  end

  it "rolls back both the password and session revocation when audit persistence fails" do
    session = user.sessions.create!(expires_at: 1.hour.from_now)
    token = user.password_reset_token
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))
    write(:patch, "/password_reset", token: token, password: new_password, password_confirmation: new_password)
    expect(response).to have_http_status(:service_unavailable)
    expect(session.reload.revoked_at).to be_nil
    expect(User.find_by_password_reset_token(token)).to eq(user)
  end

  def write(method, path, payload)
    get "/api/v1/csrf"
    csrf = response.parsed_body.fetch("data").fetch("csrf_token")
    public_send(method, "/api/v1#{path}", params: payload, as: :json, headers: { "X-CSRF-Token" => csrf })
  end

  def error_code
    response.parsed_body.dig("error", "code")
  end
end
