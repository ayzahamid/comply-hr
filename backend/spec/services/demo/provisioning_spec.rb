require "rails_helper"

RSpec.describe "Demo provisioning" do
  let(:password) { "synthetic-demo-password-01" }

  describe Demo::EnvironmentGuard do
    it "allows non-production databases and requires the exact database name in production" do
      expect(described_class.call(environment: "development", database: "comply_hr_seed_d", confirmation: nil))
        .to eq("comply_hr_seed_d")
      expect(described_class.call(environment: "production", database: "demo_db", confirmation: "demo_db")).to eq("demo_db")
      [ nil, "", "other_db", " demo_db" ].each do |confirmation|
        expect { described_class.call(environment: "production", database: "demo_db", confirmation: confirmation) }
          .to raise_error(Demo::ProvisioningError, /DEMO_SEED_CONFIRM/)
      end
    end
  end

  describe Demo::ProvisionOrganizationService do
    it "creates the active USD demo tenant with default roles once and preserves later edits" do
      organization, created = described_class.call

      expect(created).to be(true)
      expect(organization).to have_attributes(slug: "complyhr-demo", name: "ComplyHR Demo", status: "active",
        reporting_currency: "USD")
      expect(organization.roles.pluck(:system_key)).to match_array(Role::SYSTEM_KEYS)

      organization.update!(name: "ComplyHR Demo Workspace")
      reused, created = described_class.call
      expect([ reused.id, reused.name, created ]).to eq([ organization.id, "ComplyHR Demo Workspace", false ])
      expect(reused.roles.count).to eq(3)
    end

    it "refuses a tenant at the reserved slug that does not match the demo identity" do
      organization, = described_class.call
      organization.update!(status: "suspended")
      expect { described_class.call }.to raise_error(Demo::ProvisioningError, /not an active USD/)

      organization.update!(status: "active", reporting_currency: "EUR")
      expect { described_class.call }.to raise_error(Demo::ProvisioningError, /not an active USD/)

      organization.update!(reporting_currency: "USD")
      create(:user, organization: organization, email_address: "someone@customer.example.test")
      expect { described_class.call }.to raise_error(Demo::ProvisioningError, /accounts outside/)
    end
  end

  describe Demo::ProvisionAccountsService do
    let!(:organization) { Demo::ProvisionOrganizationService.call.first }

    it "provisions verified least-privilege accounts and rotates their credentials on rerun" do
      results = described_class.call(organization: organization, password: password)

      expect(results).to eq([
        { email_address: "admin@complyhr-demo.example", role: "Organization Admin", result: :created },
        { email_address: "generalist@complyhr-demo.example", role: "HR Generalist", result: :created },
        { email_address: "coordinator@complyhr-demo.example", role: "HR Coordinator", result: :created }
      ])
      admin = User.find_by!(email_address: "admin@complyhr-demo.example")
      expect(organization.reload.initial_admin).to eq(admin)
      users = organization.users.order(:id)
      expect(users.map { |user| [ user.role.system_key, user.status, user.verified_at.present? ] })
        .to eq([ [ "organization_admin", "active", true ], [ "hr_generalist", "active", true ], [ "hr_coordinator", "active", true ] ])
      expect(users).to all(satisfy { |user| user.authenticate(password) })

      generalist = users.second
      generalist.update!(role: organization.roles.find_by!(system_key: "hr_coordinator"), status: "inactive")
      session = generalist.sessions.create!(expires_at: 1.day.from_now)

      results = described_class.call(organization: organization, password: "rotated-demo-password-02")

      expect(results.pluck(:result)).to eq([ :updated, :updated, :updated ])
      expect(generalist.reload.role.system_key).to eq("hr_generalist")
      expect(generalist).to be_active
      expect(generalist.authenticate("rotated-demo-password-02")).to eq(generalist)
      expect(session.reload.revoked_at).to be_present
      expect(organization.users.count).to eq(3)
    end

    it "audits each provisioned account with its granted role and no credentials" do
      described_class.call(organization: organization, password: password)
      described_class.call(organization: organization, password: "rotated-demo-password-02")

      events = AuditLog.where(action: "users.demo_provisioned").order(:id)
      users = organization.users.order(:id).to_a
      expect(events.map { |event| [ event.organization_id, event.actor_id, event.resource_id, event.metadata ] })
        .to eq((users * 2).map { |user| [ organization.id, nil, user.id, { "role_id" => user.role_id, "after" => "active" } ] })
      expect(events.to_json).not_to include("password")

      record = ->(user, metadata) do
        Audit::RecordService.call(action: "users.demo_provisioned", resource: user, organization: user.organization,
          metadata: metadata)
      end
      outsider = create(:user)
      expect { record.call(outsider, { role_id: outsider.role_id, after: "active" }) }.to raise_error(ArgumentError)
      expect { record.call(users.first, { role_id: users.first.role_id, after: "inactive" }) }.to raise_error(ArgumentError)
      expect { record.call(users.first, { role_id: users.second.role_id, after: "active" }) }.to raise_error(ArgumentError)
      expect { record.call(users.first, { role_id: users.first.role_id, after: "active", password: "x" }) }
        .to raise_error(ArgumentError)
    end

    it "refuses identities owned elsewhere and invalid passwords without partial writes" do
      create(:user, email_address: "coordinator@complyhr-demo.example")

      expect { described_class.call(organization: organization, password: password) }
        .to raise_error(Demo::ProvisioningError, /coordinator@complyhr-demo\.example belongs to another account/)
      expect(organization.users.count).to eq(0)

      User.find_by!(email_address: "coordinator@complyhr-demo.example").destroy!
      expect { described_class.call(organization: organization, password: "short") }
        .to raise_error(ActiveRecord::RecordInvalid)
      expect(organization.users.count).to eq(0)
    end
  end

  describe Demo::ResolvePasswordService do
    let(:terminal) { double("terminal", tty?: true) }

    it "accepts DEMO_PASSWORD outside production and secure interactive input anywhere" do
      expect(described_class.call(environment: "development", env: { "DEMO_PASSWORD" => password }, input: terminal))
        .to eq(password)

      allow(terminal).to receive(:getpass).and_return(password, password)
      expect(described_class.call(environment: "production", env: {}, input: terminal)).to eq(password)
    end

    it "refuses DEMO_PASSWORD in production, mismatched confirmation, and missing input" do
      expect { described_class.call(environment: "production", env: { "DEMO_PASSWORD" => password }, input: terminal) }
        .to raise_error(Demo::ProvisioningError, /DEMO_PASSWORD is not accepted in production/)

      allow(terminal).to receive(:getpass).and_return(password, "different-password-03")
      expect { described_class.call(environment: "development", env: {}, input: terminal) }
        .to raise_error(Demo::ProvisioningError, /did not match/)

      expect { described_class.call(environment: "development", env: {}, input: double("pipe", tty?: false)) }
        .to raise_error(Demo::ProvisioningError, /DEMO_PASSWORD or an interactive terminal/)
    end
  end
end
