require "rails_helper"

RSpec.describe "Analytics", type: :request do
  let(:organization) do
    create(:organization, name: "Harbor Works", status: "active")
      .tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end
  let(:engineer) { create(:job_title, organization: organization, name: "Engineer") }
  let(:analyst) { create(:job_title, organization: organization, name: "Analyst") }
  let(:platform) { create(:department, organization: organization, name: "Platform") }
  let(:generalist) { member("hr_generalist") }
  let(:coordinator) { member("hr_coordinator") }
  let(:foreign) do
    create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end
  let(:foreign_title) { create(:job_title, organization: foreign, name: "Engineer") }

  before do
    Rails.cache.clear
    hire("40000.00", "PK", engineer, platform, created_at: 3.days.ago)
    hire("52000.00", "PK", engineer, platform, created_at: 2.days.ago)
    hire("0.00", "PK", analyst, nil, employment_status: "inactive", created_at: 1.day.ago)
    hire("90000.00", "GB", engineer, platform, created_at: 1.hour.ago)
    create(:employee, organization: foreign, job_title: foreign_title, country_code: "PK",
      annual_gross_base_salary: "999999.00")
  end

  def member(system_key, tenant = organization)
    create(:user, organization: tenant, role: tenant.roles.find_by!(system_key: system_key))
  end

  def hire(salary, country_code, job_title, department, employment_status: "active", created_at: Time.current)
    create(:employee, organization: organization, annual_gross_base_salary: salary, country_code: country_code,
      job_title: job_title, department: department, employment_status: employment_status,
      first_name: "Person", last_name: salary.delete("."), created_at: created_at.change(usec: 0))
  end

  def sign_in(user)
    get "/api/v1/csrf"
    post "/api/v1/session", params: { email_address: user.email_address, password: user.password }, as: :json,
      headers: { "X-CSRF-Token" => response.parsed_body.dig("data", "csrf_token") }
    expect(response).to have_http_status(:created)
  end

  def data
    response.parsed_body.fetch("data")
  end

  def expect_denied(path)
    get path
    expect(response).to have_http_status(:forbidden)
    expect(response.parsed_body.dig("error", "code")).to eq("forbidden")
    expect(response.body).not_to match(/salary|average|minimum|total|employee_count/)
  end

  describe "GET /api/v1/analytics/compensation" do
    it "answers a job title within a country with the exact contract shape" do
      sign_in(generalist)
      get "/api/v1/analytics/compensation", params: { country_code: "PK", job_title_id: engineer.id }

      expect(response).to have_http_status(:ok)
      expect(response.headers["Cache-Control"]).to eq("no-store")
      expect(data).to eq(
        "currency" => "USD", "employee_count" => 2, "minimum" => "40000.00", "maximum" => "52000.00",
        "average" => "46000.00", "median" => "46000.00", "total" => "92000.00",
        "distribution" => [
          { "lower" => "40000.00", "upper" => "42000.00", "count" => 1 },
          { "lower" => "42000.00", "upper" => "44000.00", "count" => 0 },
          { "lower" => "44000.00", "upper" => "46000.00", "count" => 0 },
          { "lower" => "46000.00", "upper" => "48000.00", "count" => 0 },
          { "lower" => "48000.00", "upper" => "50000.00", "count" => 0 },
          { "lower" => "50000.00", "upper" => "52000.00", "count" => 1 }
        ],
        "by_country" => [
          { "country_code" => "PK", "country_name" => "Pakistan", "employee_count" => 2, "average" => "46000.00" }
        ],
        "by_job_title" => [
          { "job_title" => { "id" => engineer.id, "name" => "Engineer" }, "employee_count" => 2, "average" => "46000.00" }
        ]
      )
    end

    it "covers every employment status of the tenant only, and returns nulls when nothing matches" do
      sign_in(generalist)
      get "/api/v1/analytics/compensation", params: { country_code: "PK" }
      expect(data).to include("employee_count" => 3, "minimum" => "0.00", "maximum" => "52000.00",
        "average" => "30666.67", "median" => "40000.00", "total" => "92000.00")

      get "/api/v1/analytics/compensation"
      expect(data).to include("employee_count" => 4, "maximum" => "90000.00", "total" => "182000.00")

      get "/api/v1/analytics/compensation", params: { country_code: "FR" }
      expect(data).to eq("currency" => "USD", "employee_count" => 0, "minimum" => nil, "maximum" => nil,
        "average" => nil, "median" => nil, "total" => nil, "distribution" => [], "by_country" => [],
        "by_job_title" => [])
    end

    it "rejects bad, foreign, and structured filters" do
      sign_in(generalist)
      [
        { job_title_id: foreign_title.id }, { job_title_id: "abc" }, { department_id: 0 },
        { employment_status: "retired" }, { employment_type: "volunteer" }, { country_code: "ZZ" },
        { country_code: [ "PK" ] }
      ].each do |filters|
        get "/api/v1/analytics/compensation", params: filters
        expect(response).to have_http_status(:unprocessable_content), filters.inspect
        expect(response.parsed_body.dig("error", "code")).to eq("validation_failed")
      end
    end

    it "denies coordinators, platform accounts, and anonymous visitors" do
      get "/api/v1/analytics/compensation"
      expect(response).to have_http_status(:unauthorized)

      sign_in(coordinator)
      expect_denied("/api/v1/analytics/compensation")
      sign_in(create(:user, :platform))
      expect_denied("/api/v1/analytics/compensation")
    end
  end

  describe "GET /api/v1/dashboard/workforce" do
    it "returns headcount, distributions, recent employees, and the salary summary to an HR Generalist" do
      create(:department, organization: organization, name: "Finance")
      sign_in(generalist)
      get "/api/v1/dashboard/workforce"

      expect(response).to have_http_status(:ok)
      expect(data.except("recent_employees")).to eq(
        "total_employees" => 4, "active_employees" => 3, "countries" => 2, "departments" => 2,
        "by_country" => [
          { "country_code" => "PK", "country_name" => "Pakistan", "employee_count" => 3 },
          { "country_code" => "GB", "country_name" => "United Kingdom", "employee_count" => 1 }
        ],
        "by_department" => [
          { "department" => { "id" => platform.id, "name" => "Platform" }, "employee_count" => 3 },
          { "department" => nil, "employee_count" => 1 }
        ],
        "compensation" => { "currency" => "USD", "total" => "182000.00", "average" => "45500.00" }
      )
      newest = organization.employees.find_by!(annual_gross_base_salary: 90000)
      expect(data.fetch("recent_employees").first).to eq("id" => newest.id, "full_name" => "Person 9000000",
        "job_title" => { "id" => engineer.id, "name" => "Engineer" }, "country_name" => "United Kingdom",
        "created_at" => newest.created_at.as_json)
      expect(data.fetch("recent_employees").map { |row| [ row["full_name"], row["country_name"] ] })
        .to eq([ [ "Person 9000000", "United Kingdom" ], [ "Person 000", "Pakistan" ],
          [ "Person 5200000", "Pakistan" ], [ "Person 4000000", "Pakistan" ] ])
    end

    it "leaves salary keys out without compensation analytics and recent rows out without employee access" do
      sign_in(coordinator)
      get "/api/v1/dashboard/workforce"
      expect(response).to have_http_status(:ok)
      expect(data.keys).to eq(%w[total_employees active_employees countries departments by_country by_department
        recent_employees])
      expect(response.body).not_to match(/salary|compensation|average|currency|total"/)

      viewer = organization.roles.create!(name: "Workforce viewer")
      viewer.permissions = Permission.where(key: "analytics.workforce.read")
      sign_in(create(:user, organization: organization, role: viewer))
      get "/api/v1/dashboard/workforce"
      expect(response).to have_http_status(:ok)
      expect(data.keys).to eq(%w[total_employees active_employees countries departments by_country by_department])
    end

    it "reports real zeros to a new organization and keeps other tenants out" do
      sign_in(member(Role::ADMIN_KEY, create(:organization, status: "active")
        .tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }))
      get "/api/v1/dashboard/workforce"

      expect(data).to eq("total_employees" => 0, "active_employees" => 0, "countries" => 0, "departments" => 0,
        "by_country" => [], "by_department" => [], "recent_employees" => [],
        "compensation" => { "currency" => "USD", "total" => nil, "average" => nil })
    end

    it "denies accounts without workforce analytics, platform accounts, and anonymous visitors" do
      get "/api/v1/dashboard/workforce"
      expect(response).to have_http_status(:unauthorized)

      sign_in(create(:user, organization: organization, role: organization.roles.create!(name: "No access")))
      expect_denied("/api/v1/dashboard/workforce")
      sign_in(create(:user, :platform))
      expect_denied("/api/v1/dashboard/workforce")
    end
  end
end
