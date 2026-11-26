require "rails_helper"
require "timeout"

RSpec.describe "Concurrent invitation acceptance", type: :service do
  self.use_transactional_tests = false

  let(:organization) do
    create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end

  after do
    Invitation.where(organization: organization).delete_all
    AuditLog.for_organization(organization).delete_all
    organization.users.destroy_all
    organization.roles.destroy_all
    organization.destroy!
  end

  it "creates one account when the same link is submitted concurrently" do
    admin = create(:user, organization: organization, role: organization.roles.find_by!(system_key: Role::ADMIN_KEY))
    invitation = Invitations::CreateService.call(actor: admin, email_address: "race@example.test",
      role_id: organization.roles.find_by!(system_key: "hr_coordinator").id)
    token = invitation.generate_token_for(:acceptance)

    results = compete(2) do
      Invitations::AcceptService.call(token: token, first_name: "Sara", last_name: "Ali",
        password: "synthetic-invitee-password", password_confirmation: "synthetic-invitee-password")
    end

    expect(results.compact.size).to eq(1)
    expect(User.where(email_address: "race@example.test").count).to eq(1)
    expect(AuditLog.where(action: "invitations.accepted", resource_id: invitation.id).count).to eq(1)
  end

  def compete(count)
    ready = Queue.new
    start = Queue.new
    workers = Array.new(count) do
      Thread.new do
        Invitation.with_connection do
          ready << true
          start.pop
          yield
        end
      end
    end
    Timeout.timeout(8) do
      count.times { ready.pop }
      count.times { start << true }
      workers.map(&:value)
    end
  ensure
    workers&.each { |worker| worker.join(5) if worker.alive? }
  end
end
