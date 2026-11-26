require "rails_helper"

RSpec.describe "Role provisioning" do
  let(:organization) { create(:organization) }

  it "synchronizes the two application catalogs without duplicating permissions" do
    2.times { Authorization::SyncCatalogService.call }

    expect(Permission.count).to eq(24)
    expect(Permission.where(scope: "platform").pluck(:key)).to include("platform.organizations.review")
    expect(Permission.where(scope: "organization").pluck(:key)).to include("compensation.update")
    expect(Permission.new(key: "employees.export", scope: "organization")).not_to be_valid
  end

  it "provisions isolated default roles and preserves customized HR grants on retry" do
    Roles::ProvisionDefaultsService.call(organization: organization)
    other = create(:organization)
    Roles::ProvisionDefaultsService.call(organization: other)

    admin = organization.roles.find_by!(system_key: "organization_admin")
    generalist = organization.roles.find_by!(system_key: "hr_generalist")
    coordinator = organization.roles.find_by!(system_key: "hr_coordinator")

    expect(admin.permissions.pluck(:key)).to match_array(Permission.where(scope: "organization").pluck(:key))
    expect(generalist.permissions.pluck(:key)).to match_array(%w[
      classifications.read employees.read employees.create employees.update_general employees.delete
      compensation.read compensation.update analytics.workforce.read analytics.compensation.read
    ])
    expect(coordinator.permissions.pluck(:key)).to match_array(%w[
      classifications.read employees.read employees.update_general analytics.workforce.read
    ])
    coordinator.permissions.delete(Permission.find_by!(key: "employees.update_general"))

    Roles::ProvisionDefaultsService.call(organization: organization)

    expect(organization.roles.count).to eq(3)
    expect(coordinator.reload.permissions.pluck(:key)).not_to include("employees.update_general")
    expect(other.roles.pluck(:id) & organization.roles.pluck(:id)).to be_empty
  end

  it "enforces tenant role assignments at the model and database boundaries" do
    Roles::ProvisionDefaultsService.call(organization: organization)
    role = organization.roles.first
    foreign_user = create(:user)
    foreign_user.role = role
    expect(foreign_user).not_to be_valid
    expect do
      User.transaction(requires_new: true) { foreign_user.update_column(:role_id, role.id) }
    end.to raise_error(ActiveRecord::InvalidForeignKey)
    expect(build(:user, :platform, role: role)).not_to be_valid
    platform_user = create(:user, :platform)
    expect do
      User.transaction(requires_new: true) { platform_user.update_column(:role_id, role.id) }
    end.to raise_error(ActiveRecord::StatementInvalid) { |error| expect(error.cause).to be_a(PG::CheckViolation) }
  end

  it "rolls back partial provisioning even when the caller rescues inside a transaction" do
    organization.roles.create!(name: "HR Coordinator")

    Organization.transaction do
      expect do
        Roles::ProvisionDefaultsService.call(organization: organization)
      end.to raise_error(ActiveRecord::RecordInvalid)
      expect(organization.roles.reload.pluck(:name)).to eq([ "HR Coordinator" ])
    end
  end

  it "enforces unique grant and override rows even if validation is bypassed" do
    Roles::ProvisionDefaultsService.call(organization: organization)
    role = organization.roles.find_by!(system_key: "hr_coordinator")
    user = create(:user, organization: organization, role: role)
    permission = Permission.find_by!(key: "employees.read")
    override = user.permission_overrides.create!(permission: permission, effect: "deny")

    expect do
      RolePermission.transaction(requires_new: true) do
        role.role_permissions.build(permission: permission).save!(validate: false)
      end
    end.to raise_error(ActiveRecord::RecordNotUnique)
    expect do
      UserPermissionOverride.transaction(requires_new: true) { override.dup.save!(validate: false) }
    end.to raise_error(ActiveRecord::RecordNotUnique)
    expect do
      UserPermissionOverride.transaction(requires_new: true) do
        override.dup.tap do |record|
          record.organization_id = create(:organization).id
          record.permission = Permission.find_by!(key: "classifications.read")
        end.save!(validate: false)
      end
    end.to raise_error(ActiveRecord::InvalidForeignKey)
  end
end
