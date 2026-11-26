require "rails_helper"

RSpec.describe "Tenant authorization API", type: :request do
  let(:organization) { create(:organization, status: "active") }
  let(:admin_role) { organization.roles.find_by!(system_key: Role::ADMIN_KEY) }
  let(:coordinator_role) { organization.roles.find_by!(system_key: "hr_coordinator") }
  let(:generalist_role) { organization.roles.find_by!(system_key: "hr_generalist") }
  let(:admin) { create(:user, organization: organization, role: admin_role) }
  let(:coordinator) { create(:user, organization: organization, role: coordinator_role) }

  before do
    Rails.cache.clear
    Roles::ProvisionDefaultsService.call(organization: organization)
  end

  it "sends uncached JSON 401 for an unauthenticated role request" do
    get "/api/v1/roles"
    expect_error(:unauthorized, "unauthenticated")
  end

  it "denies role management to an HR coordinator and a platform user" do
    [ coordinator, create(:user, :platform) ].each do |user|
      sign_in(user)
      mutate(:post, "/roles", name: "Team lead", permission_keys: [ "employees.read" ])
      expect_error(:forbidden, "forbidden")
      get "/api/v1/roles"
      expect_error(:forbidden, "forbidden")
    end
  end

  it "lists tenant roles and supported tenant capabilities" do
    other_role = create(:organization).roles.create!(name: "Foreign role")
    sign_in(admin)

    get "/api/v1/permissions"
    expect(response).to have_http_status(:ok)
    expect(data.pluck("key")).to match_array(Authorization::Catalog::ORGANIZATION_KEYS)
    expect(data.find { |permission| permission["key"] == "roles.manage" }).to include("admin_only" => true)
    expect(data.pluck("group").uniq).to eq([ "Employees", "Compensation", "Analytics", "Team management",
      "Roles and permissions", "Departments and job titles", "Organization settings", "Audit" ])
    expect(data.find { |permission| permission["key"] == "compensation.read" }).to eq("key" => "compensation.read",
      "group" => "Compensation", "label" => "View compensation", "description" => "See employee salaries.",
      "prerequisites" => [ "employees.read" ], "admin_only" => false)
    expect(data).to all(include("label" => be_present, "description" => be_present))

    get "/api/v1/roles", params: { page: 2, per_page: 2 }
    expect(response).to have_http_status(:ok)
    expect(data.pluck("id")).to eq([ admin_role.id ])
    expect(response.parsed_body["meta"]).to include("page" => 2, "per_page" => 2, "total_count" => 3)

    get "/api/v1/roles/#{coordinator_role.id}"
    expect(data).to include("name" => "HR Coordinator", "built_in" => true, "protected" => false)
    expect(data.fetch("permission_keys")).to include("employees.update_general")
    get "/api/v1/roles/#{other_role.id}"
    expect_error(:not_found, "not_found")
  end

  it "creates a custom role, replaces its grants and deletes it while unassigned" do
    sign_in(admin)
    mutate(:post, "/roles", name: "People reporting", permission_keys: [ "employees.read" ])
    expect(response).to have_http_status(:created)
    expect(data).to include("built_in" => false, "protected" => false)
    id = data.fetch("id")
    creation_request_id = response.headers.fetch("X-Request-Id")

    mutate(:patch, "/roles/#{id}", permission_keys: %w[employees.read compensation.read])
    expect(response).to have_http_status(:ok)
    expect(data.fetch("permission_keys")).to contain_exactly("compensation.read", "employees.read")

    mutate(:delete, "/roles/#{id}")
    expect(response).to have_http_status(:no_content)
    expect(organization.roles.exists?(id)).to be(false)
    events = AuditLog.for_organization(organization).where(resource_type: "Role", resource_id: id).order(:id)
    expect(events.pluck(:action)).to eq(%w[roles.created roles.updated roles.deleted])
    expect(events.second.metadata).to eq("before" => [ "employees.read" ], "after" => %w[compensation.read employees.read])
    expect(events.first).to have_attributes(actor_id: admin.id, request_id: creation_request_id)
  end

  it "rolls back an administrative mutation if its audit event fails" do
    sign_in(admin)
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))

    mutate(:post, "/roles", name: "Unrecorded role", permission_keys: [ "employees.read" ])
    expect(organization.roles.exists?(name: "Unrecorded role")).to be(false)
    expect(AuditLog.for_organization(organization)).to be_empty
  end

  it "rejects unknown, incomplete, platform, or admin-exclusive role grants" do
    sign_in(admin)
    mutate(:post, "/roles", name: "Invalid", permission_keys: [ "reports.read" ])
    expect_error(:unprocessable_content, "validation_failed")
    mutate(:post, "/roles", name: "Invalid", permission_keys: [ "compensation.update" ])
    expect_error(:unprocessable_content, "validation_failed")
    mutate(:post, "/roles", name: "Invalid", permission_keys: [ "platform.users.read" ])
    expect_error(:forbidden, "forbidden")
    mutate(:post, "/roles", name: "Invalid", permission_keys: %w[roles.read users.read roles.manage])
    expect_error(:forbidden, "forbidden")
    expect(organization.roles.count).to eq(3)
  end

  it "rejects CSRF failures and fields outside the role or override contract" do
    sign_in(admin)
    post "/api/v1/roles", params: { name: "Untrusted", permission_keys: [] }, as: :json
    expect_error(:forbidden, "csrf_invalid")

    mutate(:post, "/roles", name: "Untrusted", organization_id: create(:organization).id, permission_keys: [])
    expect_error(:unprocessable_content, "validation_failed")
    mutate(:patch, "/users/#{coordinator.id}/permissions", overrides: { "employees.read" => nil })
    expect_error(:unprocessable_content, "validation_failed")
    mutate(:patch, "/users/#{coordinator.id}/role", role_id: generalist_role.id, account_scope: "platform")
    expect_error(:unprocessable_content, "validation_failed")
  end

  it "protects built-in roles and assigned custom roles from deletion" do
    custom = organization.roles.create!(name: "Assigned role")
    coordinator.update!(role: custom)
    sign_in(admin)

    [ coordinator_role, custom ].each do |role|
      mutate(:delete, "/roles/#{role.id}")
      expect_error(:conflict, "role_in_use")
    end
    mutate(:patch, "/roles/#{admin_role.id}", permission_keys: [])
    expect_error(:forbidden, "forbidden")
  end

  it "does not disclose foreign roles or users on reads, assignments, or writes" do
    foreign_user = create(:user)
    foreign_role = foreign_user.organization.roles.create!(name: "Other role")
    sign_in(admin)

    mutate(:patch, "/roles/#{foreign_role.id}", permission_keys: [])
    expect_error(:not_found, "not_found")
    mutate(:patch, "/users/#{coordinator.id}/role", role_id: foreign_role.id)
    expect_error(:not_found, "not_found")
    mutate(:patch, "/users/#{foreign_user.id}/role", role_id: generalist_role.id)
    expect_error(:not_found, "not_found")
    get "/api/v1/users/#{foreign_user.id}/permissions"
    expect_error(:not_found, "not_found")
    mutate(:patch, "/users/#{foreign_user.id}/permissions", overrides: { "employees.read" => "allow" })
    expect_error(:not_found, "not_found")
  end

  it "assigns a role to an existing user and exposes inherited and effective access" do
    sign_in(admin)
    mutate(:patch, "/users/#{coordinator.id}/role", role_id: generalist_role.id)
    expect(response).to have_http_status(:ok)
    expect(coordinator.reload.role).to eq(generalist_role)
    expect(AuditLog.for_organization(organization).last).to have_attributes(
      action: "users.role_assigned", resource_id: coordinator.id,
      metadata: { "before" => coordinator_role.id, "after" => generalist_role.id }
    )

    get "/api/v1/users/#{coordinator.id}/permissions"
    expect(response).to have_http_status(:ok)
    expect(data.fetch("role")).to eq("id" => generalist_role.id, "name" => "HR Generalist", "protected" => false)
    get "/api/v1/users/#{admin.id}/permissions"
    expect(data.fetch("role")).to include("protected" => true)
    get "/api/v1/users/#{coordinator.id}/permissions"
    expect(data.fetch("inherited_permissions")).to include("compensation.read")
    expect(data.fetch("permissions")).to include("compensation.read")
    expect(data.fetch("overrides")).to eq({})
  end

  it "applies overrides atomically and removes an inherit override row" do
    sign_in(admin)
    path = "/users/#{coordinator.id}/permissions"
    mutate(:patch, path, overrides: { "compensation.read" => "allow", "employees.read" => "deny" })
    expect_error(:unprocessable_content, "validation_failed")
    expect(coordinator.permission_overrides).to be_empty

    mutate(:patch, path, overrides: { "compensation.read" => "allow", "employees.update_general" => "deny" })
    expect(response).to have_http_status(:ok)
    expect(data.fetch("overrides")).to eq("compensation.read" => "allow", "employees.update_general" => "deny")
    expect(data.fetch("permissions")).to include("compensation.read")
    expect(data.fetch("permissions")).not_to include("employees.update_general")

    mutate(:patch, path, overrides: { "employees.update_general" => "inherit" })
    expect(response).to have_http_status(:ok)
    expect(data.fetch("permissions")).to include("employees.update_general")
    expect(coordinator.permission_overrides.reload.count).to eq(1)
    expect(AuditLog.for_organization(organization).pluck(:action)).to eq(%w[users.overrides_updated users.overrides_updated])
    expect(AuditLog.for_organization(organization).last.metadata).to eq(
      "before" => { "employees.update_general" => "deny" }, "after" => { "employees.update_general" => "inherit" }
    )
  end

  it "refuses nondelegable or self-directed access changes" do
    sign_in(admin)
    mutate(:patch, "/users/#{admin.id}/role", role_id: coordinator_role.id, confirm_administrator_change: true)
    expect_error(:forbidden, "forbidden")
    mutate(:patch, "/users/#{admin.id}/permissions", overrides: { "employees.read" => "deny" })
    expect_error(:forbidden, "forbidden")
    mutate(:patch, "/users/#{coordinator.id}/permissions", overrides: { "users.invite" => "allow" })
    expect_error(:forbidden, "forbidden")

    other_admin = create(:user, organization: organization, role: admin_role)
    mutate(:patch, "/users/#{other_admin.id}/permissions", overrides: { "employees.read" => "deny" })
    expect_error(:forbidden, "forbidden")
  end

  it "requires explicit confirmation for admin changes and an eligible promotion target" do
    sign_in(admin)
    mutate(:patch, "/users/#{coordinator.id}/role", role_id: admin_role.id)
    expect_error(:conflict, "confirmation_required")
    coordinator.update!(status: "inactive")
    mutate(:patch, "/users/#{coordinator.id}/role", role_id: admin_role.id, confirm_administrator_change: true)
    expect_error(:conflict, "administrator_ineligible")
    coordinator.update!(status: "active")
    mutate(:patch, "/users/#{coordinator.id}/permissions", overrides: { "employees.read" => "deny" })
    expect(response).to have_http_status(:ok)
    mutate(:patch, "/users/#{coordinator.id}/role", role_id: admin_role.id, confirm_administrator_change: true)
    expect(response).to have_http_status(:ok)
    expect(coordinator.reload.role).to eq(admin_role)
    expect(coordinator.permission_overrides).to be_empty
  end

  it "prevents an actor with incomplete administrative grants from restoring a denied capability" do
    sign_in(admin)
    mutate(:patch, "/users/#{coordinator.id}/permissions", overrides: { "employees.update_general" => "deny" })
    expect(response).to have_http_status(:ok)
    admin_role.role_permissions.find_by!(permission: Permission.find_by!(key: "employees.update_general")).destroy!

    mutate(:patch, "/users/#{coordinator.id}/permissions", overrides: { "employees.update_general" => "inherit" })
    expect_error(:forbidden, "forbidden")
    expect(coordinator.permission_overrides.sole.effect).to eq("deny")
    mutate(:post, "/roles", name: "Outside delegation", permission_keys: %w[
      employees.read employees.update_general classifications.read
    ])
    expect_error(:forbidden, "forbidden")
  end

  it "checks a role edit against overrides and rolls back a restored dependent grant" do
    sign_in(admin)
    mutate(:patch, "/users/#{coordinator.id}/permissions", overrides: { "compensation.read" => "allow" })
    expect(response).to have_http_status(:ok)
    keys = coordinator_role.permissions.pluck(:key)
    mutate(:patch, "/roles/#{coordinator_role.id}", permission_keys: keys - %w[employees.read employees.update_general])
    expect(response).to have_http_status(:ok)
    expect(Authorization::ResolvePermissionsService.call(user: coordinator.reload)).not_to include("compensation.read")

    admin_role.role_permissions.find_by!(permission: Permission.find_by!(key: "compensation.read")).destroy!
    mutate(:patch, "/roles/#{coordinator_role.id}", permission_keys: keys)
    expect_error(:forbidden, "forbidden")
    expect(coordinator_role.permissions.pluck(:key)).not_to include("employees.read")
  end

  def sign_in(user)
    mutate(:post, "/session", email_address: user.email_address, password: user.password)
    expect(response).to have_http_status(:created)
  end

  def mutate(method, path, attributes = {})
    get "/api/v1/csrf"
    token = data.fetch("csrf_token")
    public_send(method, "/api/v1#{path}", params: attributes, headers: { "X-CSRF-Token" => token }, as: :json)
  end

  def data
    response.parsed_body.fetch("data")
  end

  def expect_error(status, code)
    expect(response).to have_http_status(status)
    expect(response.parsed_body.dig("error", "code")).to eq(code)
    expect(response.headers["Cache-Control"]).to include("no-store")
  end
end
