require "rails_helper"

RSpec.describe Employees::CreateService, type: :service do
  include ActiveSupport::Testing::TimeHelpers

  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:job_title) { create(:job_title, organization: organization, name: "Engineer") }
  let(:department) { create(:department, organization: organization, name: "Platform") }
  let(:admin) { member("organization_admin") }
  let(:attributes) do
    { "employee_code" => " emp-001 ", "first_name" => " Sara ", "last_name" => "Malik", "work_email" => "Sara@Example.test",
      "country_code" => "pk", "job_title_id" => job_title.id.to_s, "department_id" => department.id.to_s,
      "employment_type" => "full_time", "employment_status" => "inactive", "hire_date" => "2024-03-01",
      "annual_gross_base_salary" => "85000.50" }
  end

  def member(system_key)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key))
  end

  def override(user, key, effect)
    user.permission_overrides.create!(permission: Permission.find_by!(key: key), effect: effect)
  end

  it "creates the employee with its salary, locks the reporting currency, and audits only the code" do
    freeze_time do
      employee = described_class.call(actor: admin, attributes: attributes)

      expect(employee.reload).to have_attributes(organization_id: organization.id, employee_code: "EMP-001",
        first_name: "Sara", work_email: "sara@example.test", country_code: "PK", job_title: job_title,
        department: department, employment_status: "inactive", hire_date: Date.new(2024, 3, 1),
        annual_gross_base_salary: BigDecimal("85000.5"))
      expect(organization.reload.reporting_currency_locked_at).to eq(Time.current)
      expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "employees.created",
        resource_type: "Employee", resource_id: employee.id, actor_id: admin.id, metadata: { "employee_code" => "EMP-001" })
    end
  end

  it "keeps the first lock time on later salary writes and defaults the status to active" do
    locked_at = 2.days.ago.round
    organization.update!(reporting_currency_locked_at: locked_at)

    employee = described_class.call(actor: member("hr_generalist"), attributes: attributes.except("employment_status"))

    expect(employee.reload.employment_status).to eq("active")
    expect(organization.reload.reporting_currency_locked_at).to eq(locked_at)
  end

  it "requires the create permission with its compensation write prerequisite" do
    coordinator = member("hr_coordinator")
    generalist = member("hr_generalist")
    override(coordinator, "employees.create", "allow")
    override(generalist, "compensation.update", "deny")

    [ coordinator, generalist ].each do |actor|
      expect { described_class.call(actor: actor, attributes: attributes) }.to raise_error(Pundit::NotAuthorizedError)
    end
    expect(Employee.count).to eq(0)
  end

  it "requires a salary in the same request and records nothing without one" do
    [ attributes.except("annual_gross_base_salary"), attributes.merge("annual_gross_base_salary" => nil) ].each do |input|
      expect { described_class.call(actor: admin, attributes: input) }
        .to raise_error(ActiveRecord::RecordInvalid) { |error| expect(error.record.errors[:annual_gross_base_salary]).to be_present }
    end
    expect(Employee.count).to eq(0)
    expect(AuditLog.count).to eq(0)
    expect(organization.reload.reporting_currency_locked_at).to be_nil
  end

  it "checks the salary scale against the reporting currency" do
    organization.update!(reporting_currency: "JPY")

    expect { described_class.call(actor: admin, attributes: attributes) }.to raise_error(ActiveRecord::RecordInvalid)
    expect(described_class.call(actor: admin, attributes: attributes.merge("annual_gross_base_salary" => "8500000"))
      .reload.annual_gross_base_salary).to eq(BigDecimal("8500000"))
  end

  it "reserves the seed code prefix for the demo seed" do
    expect { described_class.call(actor: admin, attributes: attributes.merge("employee_code" => " seed-00001")) }
      .to raise_error(ActiveRecord::RecordInvalid) { |error| expect(error.record.errors[:employee_code]).to be_present }
    expect(described_class.call(actor: admin, attributes: attributes.merge("employee_code" => "SEEDS-1"))).to be_persisted
  end

  it "rejects unknown fields and foreign classifications" do
    expect { described_class.call(actor: admin, attributes: attributes.merge("organization_id" => organization.id)) }
      .to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("validation_failed") }
    foreign = create(:job_title)
    expect { described_class.call(actor: admin, attributes: attributes.merge("job_title_id" => foreign.id)) }
      .to raise_error(ActiveRecord::RecordInvalid) { |error| expect(error.record.errors[:job_title_id]).to be_present }
    expect(Employee.count).to eq(0)
  end

  it "reports a duplicate code that wins a race as a code error" do
    create(:employee, organization: organization, job_title: job_title, employee_code: "EMP-001")
    allow_any_instance_of(Employee).to receive(:valid?).and_return(true)

    expect { described_class.call(actor: admin, attributes: attributes) }
      .to raise_error(ActiveRecord::RecordInvalid) { |error| expect(error.record.errors[:employee_code]).to be_present }
    expect(Employee.count).to eq(1)
  end

  it "rolls back the employee and the currency lock when the audit event cannot be written" do
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))

    expect { described_class.call(actor: admin, attributes: attributes) }.to raise_error(ActiveRecord::RecordInvalid)
    expect(Employee.count).to eq(0)
    expect(organization.reload.reporting_currency_locked_at).to be_nil
  end
end
