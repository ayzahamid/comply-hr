require "rails_helper"

RSpec.describe "Effective organization permissions" do
  let(:organization) { create(:organization, status: "active") }
  let(:role) { organization.roles.find_by!(system_key: "hr_coordinator") }
  let(:user) { create(:user, organization: organization, role: role) }

  before { Roles::ProvisionDefaultsService.call(organization: organization) }

  it "resolves inherited grants, explicit allows and denials, and missing prerequisites" do
    expect(effective_permissions).to contain_exactly(
      "classifications.read", "employees.read", "employees.update_general", "analytics.workforce.read"
    )
    grant = override("compensation.read", "allow")
    expect(effective_permissions).to include("compensation.read")
    denial = override("employees.read", "deny")
    expect(effective_permissions).not_to include("employees.read", "employees.update_general", "compensation.read")
    denial.destroy!
    expect(effective_permissions).to include("employees.read", "employees.update_general", "compensation.read")
    grant.destroy!
    expect(effective_permissions).not_to include("compensation.read")
  end

  it "rejects retired and platform keys even if present in a tenant role" do
    retired = Permission.new(key: "retired.capability", scope: "organization")
    retired.save!(validate: false)
    [ retired, Permission.find_by!(key: "platform.organizations.read") ].each do |permission|
      role.role_permissions.build(permission: permission).save!(validate: false)
    end
    expect(effective_permissions).not_to include("retired.capability", "platform.organizations.read")
    expect(Authorization::ResolvePermissionsService.call(user: create(:user, :platform))).to match_array(
      Authorization::Catalog::PLATFORM_KEYS
    )
  end

  it "defaults to denial for missing roles and ineligible accounts or organizations" do
    override("compensation.read", "allow")
    user.update!(role: nil)
    expect(effective_permissions).to be_empty
    user.update!(role: role, status: "inactive")
    expect(effective_permissions).to be_empty
    user.update!(status: "pending_verification", verified_at: nil)
    expect(effective_permissions).to be_empty
    user.update!(status: "active", verified_at: Time.current)
    organization.update!(status: "suspended")
    expect(effective_permissions).to be_empty
  end

  it "does not honor tampered overrides for protected roles" do
    user.update!(role: organization.roles.find_by!(system_key: Role::ADMIN_KEY))
    user.permission_overrides.build(
      organization: organization, permission: Permission.find_by!(key: "users.read"), effect: "deny"
    ).save!(validate: false)
    expect(effective_permissions).to include("users.read", "users.manage", "roles.manage")
  end

  def effective_permissions
    Authorization::ResolvePermissionsService.call(user: user.reload)
  end

  def override(key, effect)
    user.permission_overrides.create!(permission: Permission.find_by!(key: key), effect: effect)
  end
end
