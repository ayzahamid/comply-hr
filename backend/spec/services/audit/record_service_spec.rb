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

  it "allows employee events with identifiers and field names only, never names or salary amounts" do
    employee = create(:employee, organization: organization, job_title: create(:job_title, organization: organization),
      employee_code: "EMP-1")
    record = ->(action, metadata) do
      Audit::RecordService.call(action: action, resource: employee, organization: organization, actor: actor, metadata: metadata)
    end

    record.call("employees.created", { employee_code: "EMP-1" })
    record.call("employees.updated", { fields: %w[first_name hire_date] })
    record.call("employees.compensation_updated", {})
    record.call("employees.deleted", { employee_code: "EMP-1" })
    expect(AuditLog.pluck(:action)).to eq(%w[employees.created employees.updated employees.compensation_updated employees.deleted])

    [
      [ "employees.created", { employee_code: "EMP-2" } ],
      [ "employees.created", { employee_code: "EMP-1", first_name: employee.first_name } ],
      [ "employees.updated", { fields: [] } ],
      [ "employees.updated", { fields: %w[annual_gross_base_salary] } ],
      [ "employees.updated", { fields: %w[first_name], after: { first_name: "Sana" } } ],
      [ "employees.compensation_updated", { after: "85000.00" } ],
      [ "employees.deleted", { employee_code: "EMP-1", annual_gross_base_salary: "85000.00" } ],
      [ "employees.created", { employee_code: role.name } ]
    ].each do |action, metadata|
      expect { record.call(action, metadata) }.to raise_error(ArgumentError)
    end
    expect { Audit::RecordService.call(action: "employees.deleted", resource: role, organization: organization, metadata: {}) }
      .to raise_error(ArgumentError)
    expect(AuditLog.count).to eq(4)
  end

  it "allows impersonation events with an allowlisted reason only, attributed to both actor and target" do
    platform_admin = create(:user, :platform)
    record = ->(action, metadata, resource = actor) do
      Audit::RecordService.call(action: action, resource: resource, organization: resource.organization,
        actor: platform_admin, effective_user: resource, metadata: metadata)
    end

    record.call("platform.impersonation_started", { reason_code: "support_request" })
    record.call("platform.impersonation_ended", { reason: "expired" })
    expect(AuditLog.pluck(:actor_id, :effective_user_id).uniq).to eq([ [ platform_admin.id, actor.id ] ])

    [
      [ "platform.impersonation_started", { reason_code: "curiosity" } ],
      [ "platform.impersonation_started", { reason_code: "support_request", password: "synthetic-secret" } ],
      [ "platform.impersonation_ended", { reason: "bored" } ],
      [ "platform.impersonation_ended", {} ]
    ].each do |action, metadata|
      expect { record.call(action, metadata) }.to raise_error(ArgumentError)
    end
    expect { record.call("platform.impersonation_started", { reason_code: "support_request" }, platform_admin) }
      .to raise_error(ArgumentError)
    expect(AuditLog.count).to eq(2)
  end
end
