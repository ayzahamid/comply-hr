require "rails_helper"
require "timeout"

RSpec.describe "Concurrent administrative changes", type: :service do
  self.use_transactional_tests = false

  it "rechecks the losing administrator after two admins try to demote each other" do
    organization = create(:organization, status: "active")
    Roles::ProvisionDefaultsService.call(organization: organization)
    admin_role = organization.roles.find_by!(system_key: Role::ADMIN_KEY)
    coordinator_role = organization.roles.find_by!(system_key: "hr_coordinator")
    first = create(:user, organization: organization, role: admin_role)
    second = create(:user, organization: organization, role: admin_role)
    contender = nil
    contender_pid = Queue.new

    organization.with_lock do
      demote(actor: first, target: second, role: coordinator_role)
      contender = Thread.new do
        Organization.with_connection do |connection|
          contender_pid << connection.raw_connection.backend_pid
          demote(actor: second, target: first, role: coordinator_role)
        end
      rescue Pundit::NotAuthorizedError => error
        error
      end

      Timeout.timeout(5) do
        pid = contender_pid.pop
        Organization.with_connection do |connection|
          until connection.select_value("SELECT pg_backend_pid() = ANY(pg_blocking_pids(#{pid}))")
            sleep 0.01
          end
        end
      end
    end

    expect(Timeout.timeout(5) { contender.value }).to be_a(Pundit::NotAuthorizedError)
    expect(first.reload.role).to eq(admin_role)
    expect(second.reload.role).to eq(coordinator_role)
  ensure
    contender&.join(5)
    AuditLog.for_organization(organization).delete_all
    User.where(organization: organization).destroy_all if organization
    organization&.roles&.destroy_all
    organization&.destroy!
  end

  def demote(actor:, target:, role:)
    Roles::AssignService.call(actor: actor, user_id: target.id, role_id: role.id, confirm_administrator_change: true)
  end
end

RSpec.describe "Last administrator protection", type: :service do
  it "rolls back an eligibility change even when the protected role has other assigned accounts" do
    organization = create(:organization, status: "active")
    Roles::ProvisionDefaultsService.call(organization: organization)
    role = organization.roles.find_by!(system_key: Role::ADMIN_KEY)
    actor = create(:user, organization: organization, role: role)
    create(:user, organization: organization, role: role, status: "inactive")
    create(:user, organization: organization, role: role, status: "pending_verification", verified_at: nil)

    expect do
      Authorization::AccessChangeService.call(actor: actor, permission: "users.manage") do |_tenant, delegation|
        delegation.actor.update!(status: "inactive")
      end
    end.to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("last_administrator") }
    expect(actor.reload).to be_active
  end

  it "checks effective administrative grants as well as account eligibility" do
    organization = create(:organization, status: "active")
    Roles::ProvisionDefaultsService.call(organization: organization)
    role = organization.roles.find_by!(system_key: Role::ADMIN_KEY)
    create(:user, organization: organization, role: role)
    role.role_permissions.find_by!(permission: Permission.find_by!(key: "users.manage")).destroy!

    expect do
      organization.with_lock { Authorization::RequireAdministratorService.call(organization: organization) }
    end.to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("last_administrator") }
  end
end
