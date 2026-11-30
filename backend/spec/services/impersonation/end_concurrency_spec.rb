require "rails_helper"
require "timeout"

RSpec.describe "Concurrent impersonation ends", type: :service do
  self.use_transactional_tests = false

  let(:organization) { create(:organization, status: "active") }
  let(:actor) { create(:user, :platform) }
  let(:target) { create(:user, organization: organization) }

  after do
    AuditLog.for_organization(organization).delete_all
    Session.where(user: actor).delete_all
    organization.users.destroy_all
    actor.destroy!
    organization.destroy!
  end

  it "audits the end once when two requests observe it at the same time" do
    session = actor.sessions.create!(expires_at: 12.hours.from_now, impersonated_user: target,
      impersonation_started_at: Time.current, impersonation_expires_at: 15.minutes.from_now,
      impersonation_reason: "support_request")
    ready = Queue.new
    go = Queue.new

    results = %w[expired exit].map do |reason|
      Thread.new do
        Session.with_connection do
          stale = Session.find(session.id)
          ready << true
          go.pop
          Impersonation::EndService.call(session: stale, reason: reason)
        end
      end
    end
    2.times { ready.pop }
    2.times { go << true }
    outcomes = results.map { |worker| Timeout.timeout(8) { worker.value } }

    expect(outcomes).to contain_exactly(true, false)
    expect(session.reload.impersonating?).to be(false)
    expect(AuditLog.where(action: "platform.impersonation_ended").count).to eq(1)
  end
end
