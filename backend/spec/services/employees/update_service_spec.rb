require "rails_helper"

RSpec.describe Employees::UpdateService, type: :service do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:job_title) { create(:job_title, organization: organization) }
  let(:department) { create(:department, organization: organization) }
  let(:coordinator) { member("hr_coordinator") }
  let!(:employee) do
    create(:employee, organization: organization, job_title: job_title, first_name: "Sara", last_name: "Malik",
      annual_gross_base_salary: "85000.00")
  end

  def member(system_key)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key))
  end

  it "updates general fields without compensation access and audits only the changed field names" do
    updated = described_class.call(actor: coordinator, employee_id: employee.id, attributes: {
      "first_name" => " Sana ", "last_name" => "Malik", "department_id" => department.id.to_s,
      "employment_status" => "terminated", "hire_date" => "2020-01-15", "work_email" => "sana@example.test"
    })

    expect(updated.reload).to have_attributes(first_name: "Sana", last_name: "Malik", department: department,
      employment_status: "terminated", hire_date: Date.new(2020, 1, 15), annual_gross_base_salary: BigDecimal("85000"))
    expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "employees.updated",
      resource_id: employee.id, actor_id: coordinator.id,
      metadata: { "fields" => %w[department_id employment_status first_name hire_date work_email] })
  end

  it "records nothing when no field changes" do
    described_class.call(actor: coordinator, employee_id: employee.id, attributes: { "first_name" => "Sara" })

    expect(AuditLog.count).to eq(0)
  end

  it "forbids any salary key atomically, even beside allowed fields or for compensation writers" do
    [ coordinator, member("organization_admin") ].each do |actor|
      [ { "annual_gross_base_salary" => "1.00" }, { "annual_gross_base_salary" => nil, "first_name" => "Changed" } ]
        .each do |attributes|
        expect { described_class.call(actor: actor, employee_id: employee.id, attributes: attributes) }
          .to raise_error(Pundit::NotAuthorizedError)
      end
    end
    expect(employee.reload).to have_attributes(first_name: "Sara", annual_gross_base_salary: BigDecimal("85000"))
    expect(AuditLog.count).to eq(0)
  end

  it "rejects the immutable code and unknown fields as invalid" do
    [ { "employee_code" => "EMP-9" }, { "first_name" => "Changed", "organization_id" => organization.id } ].each do |attributes|
      expect { described_class.call(actor: coordinator, employee_id: employee.id, attributes: attributes) }
        .to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("validation_failed") }
    end
    expect(employee.reload.first_name).to eq("Sara")
  end

  it "validates fields and keeps classifications inside the tenant" do
    expect do
      described_class.call(actor: coordinator, employee_id: employee.id,
        attributes: { "first_name" => "", "department_id" => create(:department).id })
    end.to raise_error(ActiveRecord::RecordInvalid) { |error|
      expect(error.record.errors.attribute_names).to contain_exactly(:first_name, :department_id)
    }
  end

  it "treats a foreign employee as missing and requires employees.update_general" do
    foreign = create(:employee)
    coordinator.permission_overrides.create!(permission: Permission.find_by!(key: "classifications.read"), effect: "deny")

    expect { described_class.call(actor: member("hr_generalist"), employee_id: foreign.id, attributes: { "first_name" => "X" }) }
      .to raise_error(ActiveRecord::RecordNotFound)
    expect { described_class.call(actor: coordinator, employee_id: employee.id, attributes: { "first_name" => "X" }) }
      .to raise_error(Pundit::NotAuthorizedError)
    expect([ foreign.reload.first_name, employee.reload.first_name ]).to eq(%w[Sara Sara])
  end

  it "rolls back the change when the audit event cannot be written" do
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))

    expect { described_class.call(actor: coordinator, employee_id: employee.id, attributes: { "first_name" => "Sana" }) }
      .to raise_error(ActiveRecord::RecordInvalid)
    expect(employee.reload.first_name).to eq("Sara")
  end
end
