require "rails_helper"

RSpec.describe "Organization onboarding", type: :request do
  include ActiveJob::TestHelper
  include ActiveSupport::Testing::TimeHelpers

  let(:registration) do
    {
      organization: { name: "Beacon Works", industry: "Logistics", country_code: "PK", reporting_currency: "EUR" },
      administrator: { first_name: "Mira", last_name: "Khan", email_address: "mira@signup.example.test",
                       password: "synthetic-onboarding-password", password_confirmation: "synthetic-onboarding-password" }
    }
  end

  before { Rails.cache.clear }

  it "returns the canonical country and currency options" do
    get "/api/v1/registration_options"
    expect(response).to have_http_status(:ok)
    expect(data.fetch("countries")).to include("code" => "PK", "name" => "Pakistan")
    expect(data.fetch("currencies")).to match_array(Organization::REPORTING_CURRENCIES)
    expect(data.fetch("default_currency")).to eq("USD")
  end

  it "provisions the pending tenant and designated administrator atomically and queues verification" do
    perform_enqueued_jobs { write(:post, "/organization_registrations", registration) }
    expect(response).to have_http_status(:accepted)
    organization = Organization.find_by!(name: "Beacon Works")
    user = organization.initial_admin
    expect(organization).to have_attributes(status: "pending", country_code: "PK", reporting_currency: "EUR")
    expect(organization.roles.count).to eq(3)
    expect(user).to have_attributes(status: "pending_verification", verified_at: nil, organization_id: organization.id)
    expect(user.role).to be_protected_admin
    expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "organizations.registered", actor_id: user.id)
    get "/api/v1/me"
    expect(response).to have_http_status(:unauthorized)
    mail = ActionMailer::Base.deliveries.find { |message| message.to.include?(user.email_address) }
    expect(mail.subject).to include("Verify")
    expect(mail.text_part.decoded).to include("/verify-email#token=")
  end

  it "returns identical acknowledgments for duplicate email and rolls back unrelated invalid registration" do
    write(:post, "/organization_registrations", registration)
    initial_response = response.parsed_body
    registration[:organization][:name] = "Duplicate Works"
    expect do
      write(:post, "/organization_registrations", registration)
    end.not_to have_enqueued_mail
    expect(response).to have_http_status(:accepted)
    expect(response.parsed_body).to eq(initial_response)
    expect(Organization.exists?(name: "Duplicate Works")).to be(false)

    registration[:administrator].merge!(email_address: "invalid@signup.example.test", password_confirmation: "wrong")
    write(:post, "/organization_registrations", registration)
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body.dig("error", "fields")).to have_key("password_confirmation")
    expect(Organization.exists?(name: "Duplicate Works")).to be(false)
  end

  it "leaves no tenant, user, or notification when the audit write fails" do
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))
    expect do
      write(:post, "/organization_registrations", registration)
    end.not_to have_enqueued_mail
    expect(response).to have_http_status(:service_unavailable)
    expect(Organization.exists?(name: "Beacon Works")).to be(false)
    expect(User.exists?(email_address: registration.dig(:administrator, :email_address))).to be(false)
  end

  it "consumes a valid verification token once and exposes only the proven tenant's pending status" do
    write(:post, "/organization_registrations", registration)
    user = User.find_by!(email_address: registration.dig(:administrator, :email_address))
    token = user.generate_token_for(:email_verification)
    write(:post, "/email_verification", token: token)
    expect(response).to have_http_status(:ok)
    expect(data.fetch("status")).to eq("organization_pending")
    expect(user.reload).to be_active
    expect(user.verified_at).to be_present
    get "/api/v1/registration_status"
    expect(data.fetch("status")).to eq("organization_pending")
    get "/api/v1/roles"
    expect(response).to have_http_status(:unauthorized)
    write(:post, "/email_verification", token: token)
    expect(response.parsed_body.dig("error", "code")).to eq("token_invalid")
    expect(AuditLog.where(action: "users.email_verified", resource_id: user.id).count).to eq(1)
  end

  it "rejects expired verification and invalidates links when the email changes" do
    user = create(:user, organization: create(:organization), status: "pending_verification", verified_at: nil)
    token = user.generate_token_for(:email_verification)
    travel 25.hours do
      write(:post, "/email_verification", token: token)
      expect(response.parsed_body.dig("error", "code")).to eq("token_invalid")
    end
    user.update!(email_address: "changed@signup.example.test")
    write(:post, "/email_verification", token: token)
    expect(response.parsed_body.dig("error", "code")).to eq("token_invalid")
    expect(user.reload).to be_pending_verification
  end

  it "reveals onboarding state after credential proof and throttles verified resend requests" do
    user = create(:user, organization: create(:organization), status: "pending_verification", verified_at: nil)
    write(:post, "/session", email_address: user.email_address, password: "incorrect-password")
    expect(response.parsed_body.dig("error", "code")).to eq("invalid_credentials")
    get "/api/v1/registration_status"
    expect(response).to have_http_status(:unauthorized)
    write(:post, "/session", email_address: user.email_address, password: user.password)
    expect(response).to have_http_status(:forbidden)
    expect(response.parsed_body.dig("error", "code")).to eq("email_unverified")
    expect(user.sessions).to be_empty
    get "/api/v1/registration_status"
    expect(data).to include("status" => "email_unverified", "can_resend_verification" => true)

    3.times do
      expect { write(:post, "/email_verification/resend") }.to have_enqueued_mail(OnboardingMailer, :verification)
      expect(response).to have_http_status(:accepted)
    end
    expect { write(:post, "/email_verification/resend") }.not_to have_enqueued_mail
    expect(response).to have_http_status(:too_many_requests)
  end

  def write(method, path, payload = {})
    get "/api/v1/csrf"
    public_send(method, "/api/v1#{path}", params: payload, as: :json,
      headers: { "X-CSRF-Token" => data.fetch("csrf_token") })
  end

  def data
    response.parsed_body.fetch("data")
  end
end
