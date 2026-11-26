require "rails_helper"

RSpec.describe "Employees API", type: :request do
  let(:organization) do
    create(:organization, name: "Harbor Works", status: "active")
      .tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end
  let(:engineer) { create(:job_title, organization: organization, name: "Engineer") }
  let(:platform) { create(:department, organization: organization, name: "Platform") }
  let(:admin) { member("organization_admin") }
  let(:generalist) { member("hr_generalist") }
  let(:coordinator) { member("hr_coordinator") }
  let(:new_employee) do
    { employee_code: "emp-100", first_name: "Sara", last_name: "Malik", work_email: "sara@example.test",
      country_code: "PK", job_title_id: engineer.id, department_id: platform.id, employment_type: "full_time",
      employment_status: "active", hire_date: "2024-03-01", annual_gross_base_salary: "85000.50" }
  end
  let(:salary_keys) { %w[annual_gross_base_salary currency] }

  before { Rails.cache.clear }

  def hire(**attributes)
    create(:employee, organization: organization, job_title: engineer, **attributes)
  end

  describe "creating and reading" do
    it "creates an employee with its salary and returns the full contract shape" do
      sign_in(generalist)
      write(:post, "/api/v1/employees", new_employee)

      expect(response).to have_http_status(:created)
      employee = Employee.find_by!(employee_code: "EMP-100")
      expect(data).to eq(
        "id" => employee.id, "employee_code" => "EMP-100", "first_name" => "Sara", "last_name" => "Malik",
        "full_name" => "Sara Malik", "work_email" => "sara@example.test", "country_code" => "PK",
        "country_name" => "Pakistan", "job_title" => { "id" => engineer.id, "name" => "Engineer" },
        "department" => { "id" => platform.id, "name" => "Platform" }, "employment_type" => "full_time",
        "employment_status" => "active", "hire_date" => "2024-03-01",
        "created_at" => employee.created_at.as_json, "updated_at" => employee.updated_at.as_json,
        "annual_gross_base_salary" => "85000.50", "currency" => "USD"
      )
      expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "employees.created",
        actor_id: generalist.id, metadata: { "employee_code" => "EMP-100" })
      expect(organization.reload.reporting_currency_locked_at).to be_present

      get "/api/v1/employees/#{employee.id}"
      expect(response).to have_http_status(:ok)
      expect(data.fetch("annual_gross_base_salary")).to eq("85000.50")
    end

    it "accepts explicit nulls for the optional fields" do
      sign_in(generalist)
      write(:post, "/api/v1/employees", new_employee.merge(work_email: nil, department_id: nil, hire_date: nil))

      expect(response).to have_http_status(:created)
      expect(data).to include("work_email" => nil, "department" => nil, "hire_date" => nil)
    end

    it "formats JPY salaries without decimals" do
      organization.update!(reporting_currency: "JPY")
      sign_in(admin)
      write(:post, "/api/v1/employees", new_employee.merge(annual_gross_base_salary: "8500000"))

      expect(response).to have_http_status(:created)
      expect(data).to include("annual_gross_base_salary" => "8500000", "currency" => "JPY")
    end

    it "returns field errors for invalid input and reserved or foreign values" do
      sign_in(generalist)
      write(:post, "/api/v1/employees", new_employee.merge(first_name: " ", annual_gross_base_salary: "85000.555",
        job_title_id: create(:job_title).id))
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body.dig("error", "fields").keys)
        .to contain_exactly("first_name", "annual_gross_base_salary", "job_title_id")

      write(:post, "/api/v1/employees", new_employee.merge(employee_code: "SEED-00001"))
      expect(response.parsed_body.dig("error", "fields").keys).to eq([ "employee_code" ])

      write(:post, "/api/v1/employees", new_employee.except(:annual_gross_base_salary))
      expect(response.parsed_body.dig("error", "fields").keys).to eq([ "annual_gross_base_salary" ])

      write(:post, "/api/v1/employees", new_employee.merge(organization_id: create(:organization).id))
      expect(response).to have_http_status(:unprocessable_content)
      expect(Employee.count).to eq(0)
    end

    it "requires the create permission with its compensation write prerequisite" do
      generalist.permission_overrides.create!(permission: Permission.find_by!(key: "compensation.update"), effect: "deny")
      coordinator.permission_overrides.create!(permission: Permission.find_by!(key: "employees.create"), effect: "allow")

      [ generalist, coordinator ].each do |actor|
        sign_in(actor)
        write(:post, "/api/v1/employees", new_employee)
        expect(response).to have_http_status(:forbidden)
      end
      expect(Employee.count).to eq(0)
    end

    it "shows no salary or currency key anywhere to a member without compensation.read" do
      employee = hire(department: platform)
      sign_in(coordinator)

      get "/api/v1/employees"
      expect(response).to have_http_status(:ok)
      expect(data.sole.keys).not_to include(*salary_keys)
      expect(response.parsed_body.fetch("meta").keys).to contain_exactly("page", "per_page", "total_count", "total_pages")
      get "/api/v1/employees/#{employee.id}"
      expect(data.keys).not_to include(*salary_keys)
      expect(response.body).not_to include("85000", "salary", "currency")

      get "/api/v1/employees", params: { sort: "salary" }
      expect(response).to have_http_status(:forbidden)
      expect(response.body).not_to include("salary")

      write(:patch, "/api/v1/employees/#{employee.id}", first_name: "")
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body.dig("error", "fields").keys).to eq([ "first_name" ])
    end

    it "returns 404 for foreign and missing employees" do
      foreign = create(:employee)
      sign_in(admin)

      get "/api/v1/employees/#{foreign.id}"
      expect(response).to have_http_status(:not_found)
      write(:patch, "/api/v1/employees/#{foreign.id}", first_name: "Taken")
      expect(response).to have_http_status(:not_found)
      write(:patch, "/api/v1/employees/#{foreign.id}/compensation", annual_gross_base_salary: "1.00")
      expect(response).to have_http_status(:not_found)
      write(:delete, "/api/v1/employees/#{foreign.id}")
      expect(response).to have_http_status(:not_found)
      get "/api/v1/employees/0"
      expect(response).to have_http_status(:not_found)
      expect(foreign.reload).to have_attributes(first_name: "Sara", annual_gross_base_salary: BigDecimal("85000"))
    end
  end

  describe "listing" do
    let!(:sara) { hire(employee_code: "EMP-3", first_name: "Sara", last_name: "Malik", country_code: "PK", department: platform) }
    let!(:adam) do
      hire(employee_code: "EMP-1", first_name: "Adam", last_name: "Zane", country_code: "GB", employment_type: "contractor",
        annual_gross_base_salary: "120000")
    end
    let!(:bilal) { hire(employee_code: "EMP-2", first_name: "Bilal", last_name: "Khan", country_code: "PK", employment_status: "inactive") }

    before do
      create(:employee, first_name: "Adam")
      sign_in(generalist)
    end

    it "pages by name with search, AND filters, and allowlisted sorts" do
      get "/api/v1/employees", params: { per_page: "2" }
      expect(data.pluck("id")).to eq([ adam.id, bilal.id ])
      expect(response.parsed_body.fetch("meta"))
        .to eq("page" => 1, "per_page" => 2, "total_count" => 3, "total_pages" => 2, "currency" => "USD")
      expect(data.first).to include("annual_gross_base_salary" => "120000.00", "currency" => "USD",
        "job_title" => { "id" => engineer.id, "name" => "Engineer" }, "department" => nil)

      get "/api/v1/employees", params: { page: "3", per_page: "2" }
      expect(response).to have_http_status(:ok)
      expect(data).to eq([])

      get "/api/v1/employees", params: { q: "MALIK" }
      expect(data.pluck("id")).to eq([ sara.id ])
      get "/api/v1/employees", params: { country_code: "PK", employment_status: "inactive" }
      expect(data.pluck("id")).to eq([ bilal.id ])
      get "/api/v1/employees", params: { department_id: platform.id, job_title_id: engineer.id }
      expect(data.pluck("id")).to eq([ sara.id ])
      get "/api/v1/employees", params: { employment_type: "contractor" }
      expect(data.pluck("id")).to eq([ adam.id ])
      get "/api/v1/employees", params: { sort: "code", direction: "desc" }
      expect(data.pluck("id")).to eq([ sara.id, bilal.id, adam.id ])
      get "/api/v1/employees", params: { sort: "salary", direction: "desc" }
      expect(data.pluck("id")).to eq([ adam.id, bilal.id, sara.id ])
    end

    it "rejects unknown parameters, bad values, and foreign classification filters" do
      [
        { status: "active" }, { sort: "email" }, { direction: "up" }, { per_page: "101" }, { page: "0" },
        { department_id: create(:department).id }, { job_title_id: "abc" }, { employment_type: "intern" },
        { country_code: "ZZ" }, { q: [ "sara" ] }
      ].each do |params|
        get "/api/v1/employees", params: params
        expect(response).to have_http_status(:unprocessable_content), params.inspect
        expect(response.parsed_body.dig("error", "code")).to eq("validation_failed")
      end
    end
  end

  describe "updating and deleting" do
    let!(:employee) { hire(employee_code: "EMP-7", first_name: "Sara", department: platform, hire_date: "2020-01-01") }

    it "updates general fields for a coordinator and audits field names only" do
      sign_in(coordinator)
      write(:patch, "/api/v1/employees/#{employee.id}", first_name: "Sana", work_email: nil, department_id: nil, hire_date: nil)

      expect(response).to have_http_status(:ok)
      expect(data).to include("first_name" => "Sana", "full_name" => "Sana Malik", "work_email" => nil,
        "department" => nil, "hire_date" => nil)
      expect(data.keys).not_to include(*salary_keys)
      expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "employees.updated",
        metadata: { "fields" => %w[department_id first_name hire_date] })
    end

    it "forbids salary input in a general update and changes nothing" do
      [ admin, coordinator ].each do |actor|
        sign_in(actor)
        [ { first_name: "Changed", annual_gross_base_salary: "1.00" }, { annual_gross_base_salary: nil } ].each do |payload|
          write(:patch, "/api/v1/employees/#{employee.id}", payload)
          expect(response).to have_http_status(:forbidden)
          expect(response.parsed_body.dig("error", "code")).to eq("forbidden")
        end
      end
      expect(employee.reload).to have_attributes(first_name: "Sara", annual_gross_base_salary: BigDecimal("85000"))
      expect(AuditLog.count).to eq(0)
    end

    it "rejects the employee code and unknown fields in a general update" do
      sign_in(admin)
      [ { employee_code: "EMP-8" }, { first_name: "Changed", organization_id: 1 } ].each do |payload|
        write(:patch, "/api/v1/employees/#{employee.id}", payload)
        expect(response).to have_http_status(:unprocessable_content)
      end
      expect(employee.reload).to have_attributes(employee_code: "EMP-7", first_name: "Sara")
    end

    it "updates compensation separately with its own permission" do
      sign_in(coordinator)
      write(:patch, "/api/v1/employees/#{employee.id}/compensation", annual_gross_base_salary: "91000.25")
      expect(response).to have_http_status(:forbidden)

      sign_in(generalist)
      write(:patch, "/api/v1/employees/#{employee.id}/compensation", annual_gross_base_salary: "91000.255")
      expect(response).to have_http_status(:unprocessable_content)
      expect(response.parsed_body.dig("error", "fields").keys).to eq([ "annual_gross_base_salary" ])
      write(:patch, "/api/v1/employees/#{employee.id}/compensation", annual_gross_base_salary: "91000.25", first_name: "X")
      expect(response).to have_http_status(:unprocessable_content)
      write(:patch, "/api/v1/employees/#{employee.id}/compensation", {})
      expect(response).to have_http_status(:unprocessable_content)
      expect(employee.reload.annual_gross_base_salary).to eq(BigDecimal("85000"))

      write(:patch, "/api/v1/employees/#{employee.id}/compensation", annual_gross_base_salary: "91000.25")
      expect(response).to have_http_status(:ok)
      expect(data).to include("id" => employee.id, "annual_gross_base_salary" => "91000.25", "currency" => "USD")
      expect(AuditLog.for_organization(organization).sole).to have_attributes(
        action: "employees.compensation_updated", metadata: {})
    end

    it "deletes with employees.delete and keeps an audit event with the code only" do
      sign_in(coordinator)
      write(:delete, "/api/v1/employees/#{employee.id}")
      expect(response).to have_http_status(:forbidden)

      sign_in(generalist)
      write(:delete, "/api/v1/employees/#{employee.id}")
      expect(response).to have_http_status(:no_content)
      expect(response.body).to be_empty
      expect(Employee.exists?(employee.id)).to be(false)
      expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "employees.deleted",
        metadata: { "employee_code" => "EMP-7" })
    end

    it "changes nothing when the audit event cannot be written" do
      sign_in(generalist)
      allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))

      write(:patch, "/api/v1/employees/#{employee.id}/compensation", annual_gross_base_salary: "91000.25")
      expect(response).to have_http_status(:service_unavailable)
      expect(employee.reload.annual_gross_base_salary).to eq(BigDecimal("85000"))
      expect(organization.reload.reporting_currency_locked_at).to be_nil
    end
  end

  def member(system_key)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key))
  end

  def sign_in(user)
    write(:post, "/api/v1/session", email_address: user.email_address, password: user.password)
    expect(response).to have_http_status(:created)
  end

  def write(method, url, payload = {})
    get "/api/v1/csrf"
    public_send(method, url, params: payload, as: :json, headers: { "X-CSRF-Token" => data.fetch("csrf_token") })
  end

  def data
    response.parsed_body.fetch("data")
  end
end
