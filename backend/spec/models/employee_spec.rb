require "rails_helper"

RSpec.describe Employee, type: :model do
  let(:organization) { create(:organization, status: "active") }
  let(:job_title) { create(:job_title, organization: organization, name: "Engineer") }

  def build_employee(**attributes)
    build(:employee, organization: organization, job_title: job_title, **attributes)
  end

  def expect_invalid(attribute, **attributes)
    employee = build_employee(**attributes)

    expect(employee).not_to be_valid
    expect(employee.errors[attribute]).to be_present
  end

  it "persists canonical employee details with an active default status" do
    department = create(:department, organization: organization)
    employee = create(:employee, organization: organization, job_title: job_title, department: department,
      employee_code: " ab-12 ", first_name: "  José ", last_name: " O'Neil-Ng ", work_email: " Sara@Example.TEST ",
      country_code: " gb ", employment_type: "contractor", hire_date: "2024-02-29", annual_gross_base_salary: "85000.5")

    expect(employee.reload).to have_attributes(employee_code: "AB-12", first_name: "José", last_name: "O'Neil-Ng",
      full_name: "José O'Neil-Ng", work_email: "sara@example.test", country_code: "GB", employment_type: "contractor",
      employment_status: "active", hire_date: Date.new(2024, 2, 29), annual_gross_base_salary: BigDecimal("85000.50"),
      job_title: job_title, department: department)
    expect(organization.employees).to contain_exactly(employee)
  end

  %i[employee_code first_name last_name country_code employment_type annual_gross_base_salary].each do |attribute|
    it "requires #{attribute}" do
      expect_invalid(attribute, attribute => nil)
      expect_invalid(attribute, attribute => "  ")
    end
  end

  it "requires a job title and allows no department, work email, or hire date" do
    expect_invalid(:job_title_id, job_title: nil)
    expect(build_employee(department: nil, work_email: " ", hire_date: nil)).to be_valid
    expect(build_employee(work_email: " ").tap(&:validate).work_email).to be_nil
  end

  it "bounds names at 100 characters while keeping real world characters" do
    expect(build_employee(first_name: "Zoë-Ångström", last_name: "李" * 100)).to be_valid
    expect_invalid(:first_name, first_name: "a" * 101)
    expect_invalid(:last_name, last_name: "a" * 101)
  end

  it "accepts canonical employee codes up to 32 characters" do
    expect(build_employee(employee_code: "A1-" + ("B" * 29))).to be_valid
    [ "A" * 33, "AB_12", "AB 12", "AB.12", "ÄB-1" ].each { |code| expect_invalid(:employee_code, employee_code: code) }
  end

  it "keeps employee codes unique within a tenant and immutable after creation" do
    employee = create(:employee, organization: organization, job_title: job_title, employee_code: "EMP-1")

    expect_invalid(:employee_code, employee_code: "emp-1")
    other_title = create(:job_title)
    expect(build(:employee, organization: other_title.organization, job_title: other_title, employee_code: "EMP-1"))
      .to be_valid
    employee.employee_code = "EMP-2"
    expect(employee).not_to be_valid
    expect(employee.errors[:employee_code]).to be_present
  end

  it "validates work email format and length without requiring uniqueness" do
    create(:employee, organization: organization, job_title: job_title, work_email: "shared@example.test")

    expect(build_employee(work_email: "shared@example.test")).to be_valid
    expect_invalid(:work_email, work_email: "not-an-email")
    expect_invalid(:work_email, work_email: "#{'a' * 243}@example.test")
  end

  it "accepts assigned ISO alpha-2 countries only" do
    %w[ZZ USA 12].each { |code| expect_invalid(:country_code, country_code: code) }
  end

  it "accepts only the supported employment types and statuses" do
    %w[full_time part_time contractor temporary].each do |type|
      expect(build_employee(employment_type: type)).to be_valid
    end
    %w[active inactive terminated].each do |status|
      expect(build_employee(employment_status: status)).to be_valid
    end
    expect_invalid(:employment_type, employment_type: "intern")
    expect_invalid(:employment_status, employment_status: "archived")
  end

  it "rejects an impossible hire date instead of dropping it" do
    expect_invalid(:hire_date, hire_date: "2023-02-30")
    expect_invalid(:hire_date, hire_date: "soon")
  end

  describe "annual gross base salary" do
    it "accepts zero through the maximum with up to two decimals for two-decimal currencies" do
      [ "0", "0.5", "85000.25", "999999999999.99", BigDecimal("1200.10"), 42 ].each do |amount|
        expect(build_employee(annual_gross_base_salary: amount)).to be_valid
      end
    end

    it "rejects negative, oversized, non-numeric, inexact, and over-scaled amounts before rounding" do
      [ "-1", "1000000000000", "85000.001", "abc", "1e5", " ", "85,000", 85000.5, BigDecimal("1.005") ].each do |amount|
        expect_invalid(:annual_gross_base_salary, annual_gross_base_salary: amount)
      end
    end

    it "requires whole amounts for JPY" do
      organization.update!(reporting_currency: "JPY")

      expect(build_employee(annual_gross_base_salary: "8500000")).to be_valid
      expect(build_employee(annual_gross_base_salary: "999999999999")).to be_valid
      expect_invalid(:annual_gross_base_salary, annual_gross_base_salary: "8500000.5")
      expect_invalid(:annual_gross_base_salary, annual_gross_base_salary: "8500000.00")
      expect_invalid(:annual_gross_base_salary, annual_gross_base_salary: BigDecimal("8500000.5"))
    end

    it "keeps a stored JPY salary valid when other fields change" do
      organization.update!(reporting_currency: "JPY")
      employee = create(:employee, organization: organization, job_title: job_title, annual_gross_base_salary: "8500000")

      employee = Employee.find(employee.id)
      employee.update!(first_name: "Hana")
      expect(employee.reload.annual_gross_base_salary).to eq(BigDecimal("8500000"))
    end
  end

  it "requires the job title and department to belong to the employee's tenant" do
    other = create(:organization, status: "active")

    expect_invalid(:job_title_id, job_title: create(:job_title, organization: other))
    expect_invalid(:department_id, department: create(:department, organization: other))
    missing = build_employee(job_title: nil, department_id: 0).tap { |employee| employee.job_title_id = 0 }
    expect(missing).not_to be_valid
    expect(missing.errors.attribute_names).to include(:job_title_id, :department_id)
  end

  it "prevents deleting a classification that an employee references" do
    department = create(:department, organization: organization)
    create(:employee, organization: organization, job_title: job_title, department: department)

    expect { department.destroy! }.to raise_error(ActiveRecord::DeleteRestrictionError)
    expect { job_title.destroy! }.to raise_error(ActiveRecord::DeleteRestrictionError)
  end

  describe "database integrity" do
    let!(:employee) { create(:employee, organization: organization, job_title: job_title, employee_code: "EMP-1") }
    let(:other) { create(:organization, status: "active") }

    it "rejects null required columns without model validation" do
      %i[employee_code first_name last_name job_title_id country_code employment_type employment_status
         annual_gross_base_salary].each do |attribute|
        expect { write_to_database(attribute, nil) }.to raise_error(ActiveRecord::NotNullViolation)
      end
    end

    it "rejects duplicate tenant codes and foreign classifications without model validation" do
      duplicate = create(:employee, organization: organization, job_title: job_title)

      expect { write_to_database(:employee_code, "EMP-1", id: duplicate.id) }.to raise_error(ActiveRecord::RecordNotUnique)
      expect { write_to_database(:job_title_id, create(:job_title, organization: other).id) }
        .to raise_error(ActiveRecord::InvalidForeignKey)
      expect { write_to_database(:department_id, create(:department, organization: other).id) }
        .to raise_error(ActiveRecord::InvalidForeignKey)
    end

    it "stores salaries with two-decimal numeric precision" do
      column = Employee.columns_hash.fetch("annual_gross_base_salary")

      expect([ column.sql_type, column.null ]).to eq([ "numeric(14,2)", false ])
    end

    def write_to_database(attribute, value, id: employee.id)
      Employee.transaction(requires_new: true) do
        Employee.with_connection do |connection|
          column = connection.quote_column_name(attribute)
          connection.execute("UPDATE employees SET #{column} = #{connection.quote(value)} WHERE id = #{id}")
        end
      end
    end
  end
end
