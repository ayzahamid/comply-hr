require "rails_helper"

RSpec.describe Employees::UpdateCompensationService, type: :service do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:generalist) { member("hr_generalist") }
  let!(:employee) do
    create(:employee, organization: organization, job_title: create(:job_title, organization: organization),
      annual_gross_base_salary: "85000.00")
  end

  def member(system_key)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key))
  end

  def update(actor: generalist, id: employee.id, amount: "91000.25")
    described_class.call(actor: actor, employee_id: id, annual_gross_base_salary: amount)
  end

  it "changes the salary, locks the reporting currency, and audits without amounts" do
    expect(update.reload.annual_gross_base_salary).to eq(BigDecimal("91000.25"))
    expect(organization.reload.reporting_currency_locked_at).to be_present
    expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "employees.compensation_updated",
      resource_id: employee.id, actor_id: generalist.id, metadata: {})
  end

  it "records nothing when the salary is unchanged" do
    update(amount: "85000")

    expect(AuditLog.count).to eq(0)
  end

  it "validates the amount against the reporting currency scale" do
    [ nil, "", "-1", "91000.255", "abc" ].each do |amount|
      expect { update(amount: amount) }.to raise_error(ActiveRecord::RecordInvalid) { |error|
        expect(error.record.errors.attribute_names).to eq([ :annual_gross_base_salary ])
      }
    end
    expect(employee.reload.annual_gross_base_salary).to eq(BigDecimal("85000"))
  end

  it "requires compensation.update and treats foreign employees as missing" do
    coordinator = member("hr_coordinator")
    generalist.permission_overrides.create!(permission: Permission.find_by!(key: "compensation.read"), effect: "deny")

    [ coordinator, generalist ].each do |actor|
      expect { update(actor: actor) }.to raise_error(Pundit::NotAuthorizedError)
    end
    expect { update(actor: member("organization_admin"), id: create(:employee).id) }.to raise_error(ActiveRecord::RecordNotFound)
    expect(employee.reload.annual_gross_base_salary).to eq(BigDecimal("85000"))
    expect(organization.reload.reporting_currency_locked_at).to be_nil
  end

  it "rolls back the salary and the currency lock when the audit event cannot be written" do
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))

    expect { update }.to raise_error(ActiveRecord::RecordInvalid)
    expect(employee.reload.annual_gross_base_salary).to eq(BigDecimal("85000"))
    expect(organization.reload.reporting_currency_locked_at).to be_nil
  end
end
