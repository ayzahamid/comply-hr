require "rails_helper"
require "timeout"

RSpec.describe "Concurrent account status changes", type: :service do
  self.use_transactional_tests = false

  let(:organization) do
    create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end

  after do
    AuditLog.for_organization(organization).delete_all
    organization.users.destroy_all
    organization.roles.destroy_all
    organization.destroy!
  end

  it "lets only one of two administrators deactivate the other" do
    admin_role = organization.roles.find_by!(system_key: Role::ADMIN_KEY)
    first, second = Array.new(2) { create(:user, organization: organization, role: admin_role) }

    results = [ [ first, second ], [ second, first ] ].map do |actor, target|
      Thread.new do
        User.with_connection do
          Users::ChangeStatusService.call(actor: actor, user_id: target.id, status: "inactive")
        end
      rescue Pundit::NotAuthorizedError => error
        error
      end
    end.map { |worker| Timeout.timeout(8) { worker.value } }

    expect(results.count { |result| result.is_a?(User) }).to eq(1)
    expect(organization.users.where(status: "active").count).to eq(1)
  end
end
