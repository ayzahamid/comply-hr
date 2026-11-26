require "rails_helper"

RSpec.describe Demo::SeedService do
  let(:names) { Demo::NameInput.load }
  let(:generator) { Demo::EmployeeGenerator.new(names: names) }

  def seed(count: 25, batch_size: 10)
    described_class.call(names: names, batch_size: batch_size, count: count)
  end

  def managed_codes
    Employee.where("employee_code LIKE 'SEED-%'").order(:employee_code).pluck(:employee_code)
  end

  it "creates the tenant, classifications, and generated employees in batches and locks the currency" do
    report = seed

    organization = Organization.find_by!(slug: "complyhr-demo")
    expect(report).to include(organization_created: true, created: 25, reused: 0, total: 25, batches: 3, batch_size: 10,
      departments_created: 10, job_titles_created: 19)
    expect(managed_codes).to eq((1..25).map { |number| format("SEED-%05d", number) })
    expect(organization.reporting_currency_locked_at).to be_present
    expect(organization.departments.order(:name).pluck(:name)).to eq(Demo::Catalog::DEPARTMENTS.sort)
    expect(organization.job_titles.count).to eq(19)

    expected = generator.attributes_for(7)
    employee = organization.employees.find_by!(employee_code: "SEED-00007")
    expect(employee).to have_attributes(expected.except(:job_title, :department, :work_email))
    expect(employee.work_email).to eq(expected[:work_email])
    expect(employee.job_title.name).to eq(expected[:job_title])
    expect(employee.department&.name).to eq(expected[:department])
  end

  it "reuses existing rows, preserves edits, and recreates only missing managed codes" do
    seed
    edited = Employee.find_by!(employee_code: "SEED-00002")
    edited.update!(first_name: "Edited", annual_gross_base_salary: "1.50")
    Employee.find_by!(employee_code: "SEED-00003").destroy!
    Department.find_by!(name: "Legal").update!(name: "legal")
    locked_at = Organization.find_by!(slug: "complyhr-demo").reporting_currency_locked_at

    report = seed

    expect(report).to include(organization_created: false, created: 1, reused: 24, total: 25, batches: 1,
      departments_created: 0, job_titles_created: 0)
    expect(edited.reload).to have_attributes(first_name: "Edited", annual_gross_base_salary: BigDecimal("1.50"))
    expect(Employee.find_by!(employee_code: "SEED-00003").first_name).to eq(generator.attributes_for(3)[:first_name])
    expect(managed_codes.size).to eq(25)
    expect(Organization.find_by!(slug: "complyhr-demo").reporting_currency_locked_at).to eq(locked_at)
  end

  it "writes each row with one uniqueness check and one insert, without classification lookups" do
    Demo::ProvisionOrganizationService.call
    statements = []
    callback = ->(*, payload) { statements << payload[:sql] unless payload[:name].in?(%w[SCHEMA TRANSACTION]) }

    ActiveSupport::Notifications.subscribed(callback, "sql.active_record") { seed(count: 40, batch_size: 20) }

    expect(statements.grep(/\AINSERT INTO "employees"/).size).to eq(40)
    expect(statements.grep(/\ASELECT 1 AS one FROM "employees"/).size).to eq(40)
    expect(statements.grep(/\ASELECT "(job_titles|departments)"\.\*/).size).to eq(2)
    # 2 statements per row plus a fixed cost: provisioning, 29 classification creates, and 2 batch locks.
    expect(statements.size).to be <= (2 * 40) + 80
  end

  it "rolls back only the failing batch so a rerun resumes after the committed batches" do
    calls = 0
    allow(Employee).to receive(:create!).and_wrap_original do |original, *arguments, **options|
      calls += 1
      raise ActiveRecord::RecordInvalid, Employee.new if calls == 15

      original.call(*arguments, **options)
    end

    expect { seed }.to raise_error(ActiveRecord::RecordInvalid)
    expect(managed_codes.size).to eq(10)

    allow(Employee).to receive(:create!).and_call_original
    expect(seed).to include(created: 15, reused: 10, total: 25)
  end

  it "refuses unexpected codes in the managed namespace before writing employees" do
    organization, = Demo::ProvisionOrganizationService.call
    Employee.create!(organization: organization, employee_code: "SEED-99999", first_name: "Stray", last_name: "Row",
      country_code: "US", job_title: organization.job_titles.create!(name: "Analyst"), employment_type: "full_time",
      annual_gross_base_salary: "1.00")

    expect { seed }.to raise_error(Demo::ProvisioningError, /1 unexpected employee code/)
    expect(managed_codes).to eq([ "SEED-99999" ])
    expect { seed(batch_size: 0) }.to raise_error(ArgumentError, /batch size/)
  end
end
