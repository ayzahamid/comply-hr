require "rails_helper"
require "timeout"

RSpec.describe "Concurrent organization lifecycle operations", type: :service do
  self.use_transactional_tests = false

  it "rejects a concurrent rejection after approval commits" do
    organization = create(:organization, :with_initial_admin)
    rejection = nil
    contender_pid = Queue.new

    Organization.transaction do
      Organizations::ApproveService.call(organization_id: organization.id)

      rejection = Thread.new do
        Organization.with_connection do |connection|
          contender_pid << connection.raw_connection.backend_pid
          Organizations::RejectService.call(organization_id: organization.id)
        end
      rescue Organizations::InvalidTransitionError => error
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

    expect(Timeout.timeout(5) { rejection.value }).to be_a(Organizations::InvalidTransitionError)
    expect(organization.reload.status).to eq("active")
  ensure
    rejection&.join(5)
    if organization
      AuditLog.for_organization(organization).delete_all
      organization.update!(initial_admin: nil)
      organization.users.destroy_all
      organization.roles.destroy_all
      organization.destroy!
    end
  end
end
