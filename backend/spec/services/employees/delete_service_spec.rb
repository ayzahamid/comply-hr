require "rails_helper"

RSpec.describe Employees::DeleteService, type: :service do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:generalist) { member("hr_generalist") }
  let!(:employee) do
    create(:employee, organization: organization, job_title: create(:job_title, organization: organization), employee_code: "EMP-7")
  end

  def member(system_key)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key))
  end

  it "deletes the employee and keeps an audit event with only its code" do
    expect(described_class.call(actor: generalist, employee_id: employee.id)).to be_destroyed
    expect(Employee.exists?(employee.id)).to be(false)
    expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "employees.deleted",
      resource_type: "Employee", resource_id: employee.id, actor_id: generalist.id, metadata: { "employee_code" => "EMP-7" })
  end

  it "requires employees.delete and treats foreign employees as missing" do
    expect { described_class.call(actor: member("hr_coordinator"), employee_id: employee.id) }
      .to raise_error(Pundit::NotAuthorizedError)
    expect { described_class.call(actor: generalist, employee_id: create(:employee).id) }
      .to raise_error(ActiveRecord::RecordNotFound)
    expect(Employee.count).to eq(2)
  end

  it "keeps the employee when the audit event cannot be written" do
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))

    expect { described_class.call(actor: generalist, employee_id: employee.id) }.to raise_error(ActiveRecord::RecordInvalid)
    expect(Employee.exists?(employee.id)).to be(true)
  end
end
