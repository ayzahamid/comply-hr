require "rails_helper"

RSpec.describe "Team member administration", type: :request do
  let(:organization) { tenant }
  let(:admin_role) { role(organization, Role::ADMIN_KEY) }
  let(:generalist_role) { role(organization, "hr_generalist") }
  let(:coordinator_role) { role(organization, "hr_coordinator") }
  let!(:admin) do
    create(:user, organization: organization, role: admin_role, first_name: "Mira", last_name: "Admin",
      email_address: "mira@team.example.test")
  end

  before { Rails.cache.clear }

  it "lists tenant members with search, filters, sorting, and pagination without credentials" do
    coordinator = create(:user, organization: organization, role: coordinator_role, first_name: "Zara",
      last_name: "Coordinator", email_address: "zara@team.example.test")
    unverified = create(:user, organization: organization, role: generalist_role, first_name: "Bilal",
      status: "pending_verification", verified_at: nil)
    inactive = create(:user, organization: organization, role: nil, first_name: "Omar", status: "inactive")
    other_tenant = tenant
    outsider = create(:user, organization: other_tenant, first_name: "Aaron")
    platform = create(:user, :platform)
    sign_in(admin)

    get "/api/v1/users"
    expect(response).to have_http_status(:ok)
    expect(ids).to eq([ unverified.id, admin.id, inactive.id, coordinator.id ])
    expect(data.first.keys).to match_array(%w[id first_name last_name email_address role status verified created_at])
    expect(data.first).to include("status" => "pending_verification", "verified" => false,
      "role" => { "id" => generalist_role.id, "name" => "HR Generalist" })
    expect(response.body).not_to include("password", "digest", "session")

    expect(list(q: "ZARA@team").then { ids }).to eq([ coordinator.id ])
    expect(list(q: "zara coord").then { ids }).to eq([ coordinator.id ])
    expect(list(status: "inactive").then { ids }).to eq([ inactive.id ])
    expect(list(role_id: coordinator_role.id).then { ids }).to eq([ coordinator.id ])
    list(sort: "created_at", direction: "desc", per_page: 3, page: 2)
    expect(ids).to eq([ admin.id ])
    expect(response.parsed_body.fetch("meta")).to include("total_count" => 4, "total_pages" => 2)

    [ { role_id: role(other_tenant, "hr_coordinator").id }, { status: "deleted" }, { sort: "password_digest" },
      { direction: "sideways" } ].each do |params|
      list(params)
      expect(response).to have_http_status(:unprocessable_content)
    end

    get "/api/v1/users/#{coordinator.id}"
    expect(data).to include("id" => coordinator.id, "email_address" => "zara@team.example.test")
    [ outsider, platform ].each do |user|
      get "/api/v1/users/#{user.id}"
      expect(response).to have_http_status(:not_found)
    end
  end

  it "denies team reads and status changes without the required permissions" do
    coordinator = create(:user, organization: organization, role: coordinator_role)
    sign_in(coordinator)
    get "/api/v1/users"
    expect(response).to have_http_status(:forbidden)
    write(:patch, "/api/v1/users/#{admin.id}", status: "inactive")
    expect(response).to have_http_status(:forbidden)
    expect(admin.reload).to be_active
  end

  it "deactivates a member, revokes sessions, and requires a fresh sign-in after reactivation" do
    member = create(:user, organization: organization, role: generalist_role)
    member_session = member.sessions.create!(expires_at: 1.hour.from_now)
    sign_in(admin)

    write(:patch, "/api/v1/users/#{member.id}", status: "inactive")
    expect(response).to have_http_status(:ok)
    expect(data).to include("status" => "inactive")
    expect(member_session.reload.revoked_at).to be_present
    expect(Authorization::ResolvePermissionsService.call(user: member.reload)).to be_empty
    expect(Authentication::LoginService.call(email_address: member.email_address, password: member.password)).to be_nil
    write(:patch, "/api/v1/users/#{member.id}", status: "inactive")
    expect(response).to have_http_status(:conflict)
    expect(error_code).to eq("invalid_transition")

    write(:patch, "/api/v1/users/#{member.id}", status: "active")
    expect(data).to include("status" => "active")
    expect(Authentication::ResolveSessionService.call(session_id: member_session.id)).to be_nil
    expect(Authentication::LoginService.call(email_address: member.email_address, password: member.password)).to be_present
    events = AuditLog.for_organization(organization).order(:id)
    expect(events.map { |event| [ event.action, event.actor_id, event.resource_id, event.metadata ] }).to eq([
      [ "users.deactivated", admin.id, member.id, { "before" => "active", "after" => "inactive" } ],
      [ "users.reactivated", admin.id, member.id, { "before" => "inactive", "after" => "active" } ]
    ])
  end

  it "returns an unverified member to pending verification on reactivation" do
    member = create(:user, organization: organization, role: generalist_role, status: "pending_verification", verified_at: nil)
    sign_in(admin)
    write(:patch, "/api/v1/users/#{member.id}", status: "inactive")
    write(:patch, "/api/v1/users/#{member.id}", status: "active")
    expect(data).to include("status" => "pending_verification", "verified" => false)
  end

  it "protects the actor, foreign and platform accounts, and rolls back when a guard or audit write fails" do
    member = create(:user, organization: organization, role: generalist_role)
    member_session = member.sessions.create!(expires_at: 1.hour.from_now)
    sign_in(admin)
    write(:patch, "/api/v1/users/#{admin.id}", status: "inactive")
    expect(response).to have_http_status(:forbidden)
    [ create(:user, organization: tenant), create(:user, :platform) ].each do |user|
      write(:patch, "/api/v1/users/#{user.id}", status: "inactive")
      expect(response).to have_http_status(:not_found)
    end
    [ { status: "suspended" }, { status: "inactive", role_id: admin_role.id } ].each do |payload|
      write(:patch, "/api/v1/users/#{member.id}", payload)
      expect(response).to have_http_status(:unprocessable_content)
    end

    allow(Authorization::RequireAdministratorService).to receive(:call)
      .and_raise(Authorization::ChangeError.new("last_administrator", "Keep an administrator."))
    write(:patch, "/api/v1/users/#{member.id}", status: "inactive")
    expect(error_code).to eq("last_administrator")
    allow(Authorization::RequireAdministratorService).to receive(:call).and_call_original
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))
    write(:patch, "/api/v1/users/#{member.id}", status: "inactive")
    expect(response).to have_http_status(:service_unavailable)
    expect(member.reload).to be_active
    expect(member_session.reload.revoked_at).to be_nil
  end

  def tenant
    create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end

  def role(tenant, key)
    tenant.roles.find_by!(system_key: key)
  end

  def list(params = {})
    get "/api/v1/users", params: params
  end

  def ids
    data.map { |row| row.fetch("id") }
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
