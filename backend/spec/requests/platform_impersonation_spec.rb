require "rails_helper"

RSpec.describe "Platform impersonation", type: :request do
  include ActiveSupport::Testing::TimeHelpers

  let(:organization) do
    create(:organization, name: "Harbor Works", status: "active")
      .tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end
  let(:actor) { create(:user, :platform, first_name: "Priya", last_name: "Ops") }
  let(:admin) { member("organization_admin", first_name: "Mira", last_name: "Admin") }
  let(:generalist) { member("hr_generalist", first_name: "Noor", last_name: "Khan") }
  let(:engineer) { create(:job_title, organization: organization, name: "Engineer") }
  let!(:employee) do
    create(:employee, organization: organization, job_title: engineer, first_name: "Sara",
      annual_gross_base_salary: "91234.50")
  end
  let(:salary_keys) { %w[annual_gross_base_salary currency] }

  before { Rails.cache.clear }

  describe "starting" do
    it "rotates into a read-only, salary-free session for the target and audits the start" do
      sign_in(actor)
      original = actor.sessions.sole
      original_cookie = cookies[:session_id]
      original_token = csrf_token

      freeze_time do
        start(generalist)

        expect(response).to have_http_status(:created)
        expect(data.keys).to contain_exactly("id", "first_name", "last_name", "email_address", "account_scope",
          "organization", "role", "permissions", "platform_permissions", "impersonation")
        expect(data).to include(
          "id" => generalist.id, "first_name" => "Noor", "last_name" => "Khan", "account_scope" => "organization",
          "organization" => { "id" => organization.id, "name" => "Harbor Works", "reporting_currency" => "USD" },
          "role" => { "id" => generalist.role_id, "name" => "HR Generalist" },
          "permissions" => %w[analytics.workforce.read classifications.read employees.read],
          "platform_permissions" => []
        )
        expect(data.fetch("impersonation")).to eq(
          "actor" => { "first_name" => "Priya", "last_name" => "Ops" },
          "started_at" => Time.current.as_json, "expires_at" => 15.minutes.from_now.as_json,
          "reason_code" => "support_request"
        )
      end

      rotated = actor.sessions.where(revoked_at: nil).sole
      expect(rotated).to have_attributes(impersonated_user_id: generalist.id, impersonation_reason: "support_request",
        expires_at: original.expires_at)
      expect(original.reload.revoked_at).to be_present
      expect(cookies[:session_id]).not_to eq(original_cookie)

      started = AuditLog.where(action: "platform.impersonation_started").sole
      expect(started).to have_attributes(actor_id: actor.id, effective_user_id: generalist.id,
        organization_id: organization.id, resource_type: "User", resource_id: generalist.id,
        metadata: { "reason_code" => "support_request" })

      me = data
      get "/api/v1/me"
      expect(data).to eq(me)

      delete "/api/v1/platform/impersonation", headers: { "X-CSRF-Token" => original_token }, as: :json
      expect(error_code).to eq("csrf_invalid")

      cookies[:session_id] = original_cookie
      get "/api/v1/me"
      expect(response).to have_http_status(:unauthorized)
    end

    it "reports no impersonation for an ordinary session" do
      sign_in(actor)
      get "/api/v1/me"
      expect(data.fetch("impersonation")).to be_nil
      expect(data.fetch("platform_permissions")).to include("platform.impersonation.start")
    end

    it "requires the actor's current password without revealing anything else" do
      sign_in(actor)
      start(generalist, password: "not-the-password")
      expect(response).to have_http_status(:unprocessable_content)
      expect(error_code).to eq("reauthentication_failed")

      start(generalist, password: nil)
      expect(response).to have_http_status(:unprocessable_content)
      expect(error_code).to eq("validation_failed")

      expect(actor.sessions.sole.revoked_at).to be_nil
      expect(Session.where.not(impersonated_user_id: nil)).to be_empty
      expect(AuditLog.where(action: "platform.impersonation_started")).to be_empty
    end

    it "accepts only an allowlisted reason code" do
      sign_in(actor)
      [ nil, "", "because I said so", [ "support_request" ] ].each do |reason|
        start(generalist, reason: reason)
        expect(response).to have_http_status(:unprocessable_content)
        expect(error_code).to eq("validation_failed")
      end
      expect(Session.where.not(impersonated_user_id: nil)).to be_empty
    end

    it "returns 404 for unknown and platform targets and 409 for ineligible members" do
      sign_in(actor)
      start(User.maximum(:id).to_i + 1)
      expect(response).to have_http_status(:not_found)
      start(create(:user, :platform))
      expect(response).to have_http_status(:not_found)
      start(actor)
      expect(response).to have_http_status(:not_found)

      inactive = member("hr_generalist", status: "inactive")
      unverified = member("hr_generalist", status: "pending_verification", verified_at: nil)
      suspended = create(:user, organization: create(:organization, status: "suspended"))
      pending = create(:user, organization: create(:organization, status: "pending"))
      [ inactive, unverified, suspended, pending ].each do |target|
        start(target)
        expect(response).to have_http_status(:conflict)
        expect(error_code).to eq("impersonation_target_ineligible")
      end

      expect(actor.sessions.sole.revoked_at).to be_nil
      expect(AuditLog.where(action: "platform.impersonation_started")).to be_empty
    end

    it "requires platform.impersonation.start" do
      sign_in(admin)
      start(generalist, password: admin.password)
      expect(response).to have_http_status(:forbidden)
      expect(error_code).to eq("forbidden")

      allow(Authorization::ResolvePermissionsService).to receive(:call).and_wrap_original do |original, **arguments|
        original.call(**arguments) - [ "platform.impersonation.start" ]
      end
      sign_in(actor)
      start(generalist)
      expect(response).to have_http_status(:forbidden)
      expect(Session.where.not(impersonated_user_id: nil)).to be_empty
    end

    it "rejects a nested start while impersonating" do
      sign_in(actor)
      start(generalist)
      start(admin)
      expect(response).to have_http_status(:forbidden)
      expect(error_code).to eq("impersonation_read_only")
      expect(Session.where.not(impersonated_user_id: nil).sole.impersonated_user_id).to eq(generalist.id)
      expect(AuditLog.where(action: "platform.impersonation_started").count).to eq(1)
    end

    it "rate limits start attempts per platform account" do
      sign_in(actor)
      freeze_time do
        10.times { start(generalist, password: "not-the-password") }
        start(generalist)
        expect(response).to have_http_status(:too_many_requests)
        expect(error_code).to eq("rate_limited")
      end
      travel 15.minutes + 1.second do
        start(generalist)
        expect(response).to have_http_status(:created)
      end
    end
  end

  describe "while impersonating" do
    it "hides salaries from an organization admin target" do
      sign_in(actor)
      start(admin)
      expect(data.fetch("permissions")).to all(end_with(".read"))
      expect(data.fetch("permissions")).not_to include("compensation.read", "analytics.compensation.read")

      get "/api/v1/employees"
      expect(response).to have_http_status(:ok)
      expect(data.sole.keys).not_to include(*salary_keys)
      expect(response.parsed_body.fetch("meta").keys).not_to include("currency")

      get "/api/v1/employees/#{employee.id}"
      expect(response).to have_http_status(:ok)
      expect(data.keys).not_to include(*salary_keys)
      expect(response.body).not_to include("91234")

      get "/api/v1/analytics/compensation"
      expect(response).to have_http_status(:forbidden)

      get "/api/v1/dashboard/workforce"
      expect(response).to have_http_status(:ok)
      expect(data.keys).not_to include("compensation")
    end

    it "rejects every write with impersonation_read_only and changes nothing" do
      sign_in(actor)
      start(admin)
      before_counts = [ Role.count, Invitation.count, AuditLog.count ]

      write(:patch, "/api/v1/employees/#{employee.id}", first_name: "Changed")
      expect_read_only
      write(:post, "/api/v1/roles", name: "Auditor", permission_keys: [ "employees.read" ])
      expect_read_only
      write(:post, "/api/v1/invitations", email_address: "new.member@example.test", role_id: generalist.role_id)
      expect_read_only
      write(:patch, "/api/v1/organization", name: "Renamed Works")
      expect_read_only
      write(:patch, "/api/v1/password_reset", token: "x", password: "replacement-password", password_confirmation:
        "replacement-password")
      expect_read_only
      write(:post, "/api/v1/session", email_address: admin.email_address, password: admin.password)
      expect_read_only

      expect(employee.reload.first_name).to eq("Sara")
      expect(organization.reload.name).to eq("Harbor Works")
      expect([ Role.count, Invitation.count, AuditLog.count ]).to eq(before_counts)
      get "/api/v1/me"
      expect(response).to have_http_status(:ok)
      expect(data.fetch("impersonation")).to be_present
    end

    it "denies platform endpoints" do
      sign_in(actor)
      start(generalist)

      get "/api/v1/platform/organizations"
      expect(response).to have_http_status(:forbidden)
      get "/api/v1/platform/overview"
      expect(response).to have_http_status(:forbidden)
      get "/api/v1/platform/organizations/#{organization.id}/users"
      expect(response).to have_http_status(:forbidden)
    end
  end

  describe "ending" do
    it "exits to a fresh plain session for the actor and audits the end once" do
      sign_in(actor)
      start(generalist)
      impersonating = Session.where.not(impersonated_user_id: nil).sole
      impersonating_cookie = cookies[:session_id]

      write(:delete, "/api/v1/platform/impersonation")
      expect(response).to have_http_status(:ok)
      expect(data).to include("id" => actor.id, "account_scope" => "platform", "organization" => nil,
        "permissions" => [], "impersonation" => nil)
      expect(data.fetch("platform_permissions")).to include("platform.organizations.read")

      expect(impersonating.reload).to have_attributes(impersonated_user_id: nil, impersonation_started_at: nil,
        impersonation_expires_at: nil, impersonation_reason: nil)
      expect(impersonating.revoked_at).to be_present
      fresh = actor.sessions.where(revoked_at: nil).sole
      expect(fresh).to have_attributes(impersonated_user_id: nil, expires_at: impersonating.expires_at)
      expect(cookies[:session_id]).not_to eq(impersonating_cookie)

      ended = AuditLog.where(action: "platform.impersonation_ended").sole
      expect(ended).to have_attributes(actor_id: actor.id, effective_user_id: generalist.id,
        organization_id: organization.id, metadata: { "reason" => "exit" })

      write(:delete, "/api/v1/platform/impersonation")
      expect(response).to have_http_status(:forbidden)
      get "/api/v1/platform/organizations"
      expect(response).to have_http_status(:ok)

      cookies[:session_id] = impersonating_cookie
      get "/api/v1/me"
      expect(response).to have_http_status(:unauthorized)
      expect(AuditLog.where(action: "platform.impersonation_ended").count).to eq(1)
    end

    it "expires after 15 minutes and restores the actor" do
      sign_in(actor)
      start(generalist)

      travel 15.minutes + 1.second do
        get "/api/v1/employees"
        expect(response).to have_http_status(:forbidden)
        get "/api/v1/me"
        expect(response).to have_http_status(:ok)
        expect(data).to include("id" => actor.id, "impersonation" => nil)
      end

      expect(AuditLog.where(action: "platform.impersonation_ended").sole.metadata).to eq("reason" => "expired")
    end

    it "ends when the target is deactivated" do
      sign_in(actor)
      start(generalist)
      generalist.update!(status: "inactive")

      get "/api/v1/me"
      expect(data).to include("id" => actor.id, "impersonation" => nil)
      expect(AuditLog.where(action: "platform.impersonation_ended").sole.metadata).to eq("reason" => "target_ineligible")
    end

    it "ends when the target organization is suspended" do
      sign_in(actor)
      start(generalist)
      Organizations::SuspendService.call(organization_id: organization.id)

      get "/api/v1/employees"
      expect(response).to have_http_status(:forbidden)
      get "/api/v1/me"
      expect(data).to include("id" => actor.id, "impersonation" => nil)
      expect(AuditLog.where(action: "platform.impersonation_ended").sole.metadata).to eq("reason" => "target_ineligible")
    end

    it "ends on logout" do
      sign_in(actor)
      start(generalist)

      write(:delete, "/api/v1/session")
      expect(response).to have_http_status(:no_content)
      expect(Session.where.not(impersonated_user_id: nil)).to be_empty
      get "/api/v1/me"
      expect(response).to have_http_status(:unauthorized)
      expect(AuditLog.where(action: "platform.impersonation_ended").sole.metadata).to eq("reason" => "logout")
    end

    it "records exactly one start and one end with allowlisted metadata and no secrets" do
      sign_in(actor)
      start(generalist)
      get "/api/v1/me"
      write(:delete, "/api/v1/platform/impersonation")

      events = AuditLog.where("action LIKE 'platform.impersonation%'").order(:id)
      expect(events.map(&:action)).to eq(%w[platform.impersonation_started platform.impersonation_ended])
      expect(events.map { |event| event.metadata.keys }).to eq([ [ "reason_code" ], [ "reason" ] ])
      expect(events.to_json).not_to include(actor.password, generalist.email_address, "91234")
    end
  end

  def member(system_key, **attributes)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key), **attributes)
  end

  def start(target, reason: "support_request", password: actor.password)
    target_id = target.is_a?(User) ? target.id : target
    write(:post, "/api/v1/platform/impersonation", user_id: target_id, reason_code: reason, password: password)
  end

  def sign_in(user)
    write(:post, "/api/v1/session", email_address: user.email_address, password: user.password)
    expect(response).to have_http_status(:created)
  end

  def csrf_token
    get "/api/v1/csrf"
    data.fetch("csrf_token")
  end

  def write(method, url, payload = {})
    public_send(method, url, params: payload, as: :json, headers: { "X-CSRF-Token" => csrf_token })
  end

  def expect_read_only
    expect(response).to have_http_status(:forbidden)
    expect(error_code).to eq("impersonation_read_only")
  end

  def data
    response.parsed_body.fetch("data")
  end

  def error_code
    response.parsed_body.dig("error", "code")
  end
end
