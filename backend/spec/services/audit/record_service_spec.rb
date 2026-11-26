require "rails_helper"

RSpec.describe "Audit recording" do
  let(:organization) { create(:organization, status: "active") }
  let(:actor) { create(:user, organization: organization) }
  let(:role) { organization.roles.create!(name: "Reporting") }

  it "records an append-only event scoped to its organization" do
    event = Audit::RecordService.call(
      action: "roles.created", resource: role, organization: organization, actor: actor,
      metadata: { after: [ "employees.read" ] }, request_id: "test-request"
    )

    expect(AuditLog.for_organization(organization)).to contain_exactly(event)
    expect(AuditLog.for_organization(create(:organization))).to be_empty
    expect(event).to have_attributes(
      actor_id: actor.id, resource_type: "Role", resource_id: role.id,
      metadata: { "after" => [ "employees.read" ] }, request_id: "test-request"
    )
    expect(event.occurred_at).to be_within(1.second).of(Time.current)
    expect { event.update!(action: "roles.deleted") }.to raise_error(ActiveRecord::ReadOnlyRecord)
    expect { event.destroy! }.to raise_error(ActiveRecord::ReadOnlyRecord)
  end

  it "rejects unapproved metadata fields, values, and foreign tenant attribution" do
    record = ->(metadata, tenant) do
      Audit::RecordService.call(action: "roles.created", resource: role, organization: tenant,
        actor: actor, metadata: metadata)
    end

    expect { record.call({ after: [], token: "synthetic-secret" }, organization) }.to raise_error(ArgumentError)
    expect { record.call({ after: [ "synthetic-secret" ] }, organization) }.to raise_error(ArgumentError)
    expect { record.call({ after: [] }, create(:organization)) }.to raise_error(ArgumentError)
    expect(AuditLog.count).to eq(0)
  end
end
