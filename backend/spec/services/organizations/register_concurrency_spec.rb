require "rails_helper"
require "timeout"

RSpec.describe "Concurrent organization registration", type: :service do
  self.use_transactional_tests = false

  before { Authorization::SyncCatalogService.call }

  after do
    organizations = Organization.where(name: "Concurrent Signup")
    AuditLog.where(organization_id: organizations.select(:id)).delete_all
    organizations.update_all(initial_admin_id: nil)
    User.where(organization_id: organizations.select(:id)).destroy_all
    organizations.find_each { |organization| organization.roles.destroy_all }
    organizations.destroy_all
  end

  it "assigns distinct slugs to concurrent registrations with the same organization name" do
    results = compete("first@concurrency.example.test", "second@concurrency.example.test")
    expect(results.compact.map(&:slug).uniq.size).to eq(2)
  end

  it "persists one tenant when concurrent registrations use the same normalized email" do
    results = compete("duplicate@concurrency.example.test", " DUPLICATE@concurrency.example.test ")
    expect(results.compact.size).to eq(1)
    expect(Organization.where(name: "Concurrent Signup").count).to eq(1)
  end

  def compete(*addresses)
    ready = Queue.new
    start = Queue.new
    workers = addresses.map do |address|
      Thread.new do
        Organization.with_connection do
          ready << true
          start.pop
          Organizations::RegisterService.call(
            organization_attributes: { name: "Concurrent Signup", industry: "Technology", country_code: "PK" },
            admin_attributes: { first_name: "Mira", last_name: "Khan", email_address: address,
                                password: "synthetic-onboarding-password", password_confirmation: "synthetic-onboarding-password" }
          )
        end
      end
    end
    Timeout.timeout(8) do
      workers.size.times { ready.pop }
      workers.size.times { start << true }
      workers.map(&:value)
    end
  ensure
    workers&.each { |worker| worker.join(5) if worker.alive? }
  end
end
