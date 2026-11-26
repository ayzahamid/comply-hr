require "rails_helper"

RSpec.describe Employees::ListService, type: :service do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:engineer) { create(:job_title, organization: organization, name: "Engineer") }
  let(:analyst) { create(:job_title, organization: organization, name: "Analyst") }
  let(:platform) { create(:department, organization: organization, name: "Platform") }
  let(:generalist) { context_for("hr_generalist") }
  let(:coordinator) { context_for("hr_coordinator") }
  let!(:sara) do
    hire(employee_code: "EMP-003", first_name: "Sara", last_name: "Malik", country_code: "PK", job_title: engineer,
      department: platform, hire_date: "2021-05-01", annual_gross_base_salary: "90000")
  end
  let!(:adam) do
    hire(employee_code: "EMP-001", first_name: "Adam", last_name: "Zane", country_code: "GB", job_title: analyst,
      employment_type: "contractor", employment_status: "inactive", annual_gross_base_salary: "70000")
  end
  let!(:adam_twin) do
    hire(employee_code: "EMP-002", first_name: "Adam", last_name: "Zane", country_code: "US", job_title: engineer,
      department: platform, hire_date: "2019-01-01", annual_gross_base_salary: "120000.50")
  end
  let!(:foreign) { create(:employee, first_name: "Adam", employee_code: "EMP-004") }

  def hire(**attributes)
    create(:employee, organization: organization, **attributes)
  end

  def context_for(system_key)
    Authorization::Context.new(create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key)))
  end

  def list(context = generalist, **params)
    described_class.call(scope: Employee.where(organization_id: organization.id), context: context, params: params.stringify_keys)
  end

  def ids(context = generalist, **params)
    list(context, **params).fetch(:rows).map(&:id)
  end

  def expect_invalid(**params)
    expect { list(**params) }.to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("validation_failed") }
  end

  it "lists the tenant's employees by first name, last name, and ID with classifications preloaded" do
    result = list

    expect(result.fetch(:rows).map(&:id)).to eq([ adam.id, adam_twin.id, sara.id ])
    expect(result.fetch(:meta)).to eq(page: 1, per_page: 25, total_count: 3, total_pages: 1)
    expect(result.fetch(:rows)).to all(satisfy { |row| row.association(:job_title).loaded? && row.association(:department).loaded? })
  end

  it "runs a fixed number of queries however many rows it returns" do
    create_list(:employee, 5, organization: organization, job_title: analyst, department: platform)
    generalist.permissions
    queries = []
    callback = ->(*, payload) { queries << payload[:sql] unless payload[:name] == "SCHEMA" }

    ActiveSupport::Notifications.subscribed(callback, "sql.active_record") { list.fetch(:rows).each(&:job_title) }

    expect(queries.size).to eq(4)
  end

  it "searches codes, first names, last names, and full names without case and with literal wildcards" do
    expect(ids(q: "emp-003")).to eq([ sara.id ])
    expect(ids(q: "  sara m ")).to eq([ sara.id ])
    expect(ids(q: "zan")).to eq([ adam.id, adam_twin.id ])
    expect(ids(q: "%")).to eq([])
    expect(ids(q: "")).to eq([ adam.id, adam_twin.id, sara.id ])
  end

  it "combines the five filters with AND" do
    expect(ids(country_code: "pk")).to eq([ sara.id ])
    expect(ids(department_id: platform.id.to_s)).to eq([ adam_twin.id, sara.id ])
    expect(ids(job_title_id: engineer.id.to_s, department_id: platform.id.to_s, country_code: "US")).to eq([ adam_twin.id ])
    expect(ids(employment_type: "contractor")).to eq([ adam.id ])
    expect(ids(employment_status: "active", q: "adam")).to eq([ adam_twin.id ])
    expect(ids(employment_status: "terminated")).to eq([])
  end

  it "sorts by allowlisted columns in either direction with an ID tiebreaker" do
    expect(ids(sort: "name", direction: "desc")).to eq([ sara.id, adam_twin.id, adam.id ])
    expect(ids(sort: "code")).to eq([ adam.id, adam_twin.id, sara.id ])
    expect(ids(sort: "country", direction: "desc")).to eq([ adam_twin.id, sara.id, adam.id ])
    expect(ids(sort: "hire_date")).to eq([ adam_twin.id, sara.id, adam.id ])
    expect(ids(sort: "hire_date", direction: "desc")).to eq([ sara.id, adam_twin.id, adam.id ])
    expect(ids(sort: "created_at", direction: "desc")).to eq([ adam_twin.id, adam.id, sara.id ])
  end

  it "sorts by salary only for callers who can read compensation" do
    expect(ids(sort: "salary", direction: "desc")).to eq([ adam_twin.id, sara.id, adam.id ])
    expect(list.fetch(:rows).first.annual_gross_base_salary).to eq(BigDecimal("70000"))

    expect { list(coordinator, sort: "salary") }.to raise_error(Pundit::NotAuthorizedError)
    expect { list(coordinator, sort: "salary", direction: "sideways") }.to raise_error(Pundit::NotAuthorizedError)
  end

  it "loads no salary for callers without compensation.read" do
    rows = list(coordinator).fetch(:rows)

    expect(rows.map(&:id)).to eq([ adam.id, adam_twin.id, sara.id ])
    expect(rows.first.has_attribute?(:annual_gross_base_salary)).to be(false)
    expect { rows.first.annual_gross_base_salary }.to raise_error(ActiveModel::MissingAttributeError)
  end

  it "paginates with bounded page sizes and returns an empty off-end page" do
    second = list(page: "2", per_page: "2")

    expect(second.fetch(:rows).map(&:id)).to eq([ sara.id ])
    expect(second.fetch(:meta)).to eq(page: 2, per_page: 2, total_count: 3, total_pages: 2)
    expect(list(page: "9", per_page: "100").fetch(:rows)).to be_empty
    [ { page: "0" }, { page: "x" }, { per_page: "101" }, { per_page: "0" }, { page: "1.5" } ].each { |params| expect_invalid(**params) }
  end

  it "rejects unknown parameters, malformed values, and missing or foreign classifications" do
    foreign_department = create(:department)
    [
      { status: "active" }, { sort: "salary_band" }, { sort: "email" }, { direction: "up" }, { country_code: "ZZ" },
      { employment_type: "intern" }, { employment_status: "archived" }, { department_id: foreign_department.id.to_s },
      { job_title_id: "0" }, { job_title_id: "abc" }, { q: "a" * 151 }, { q: [ "sara" ] }, { country_code: { "a" => "b" } }
    ].each { |params| expect_invalid(**params) }
  end
end
