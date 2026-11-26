require "rails_helper"

RSpec.describe Dashboard::WorkforceService, type: :service do
  let(:organization) { create(:organization, status: "active") }
  let(:engineer) { create(:job_title, organization: organization, name: "Engineer") }
  let(:platform) { create(:department, organization: organization, name: "Platform") }
  let(:people) { create(:department, organization: organization, name: "People") }
  let(:workforce_only) { context_with(%w[analytics.workforce.read]) }
  let(:everything) { context_with(%w[analytics.workforce.read employees.read compensation.read analytics.compensation.read]) }

  def context_with(permissions, organization_id: organization.id)
    Struct.new(:organization_id, :permissions).new(organization_id, permissions)
  end

  def hire(salary, country_code, department, status, days_ago)
    create(:employee, organization: organization, job_title: engineer, department: department,
      country_code: country_code, employment_status: status, annual_gross_base_salary: salary,
      first_name: "Person", last_name: days_ago.to_s, created_at: days_ago.days.ago.change(usec: 0))
  end

  def overview(context)
    described_class.call(scope: Employee.where(organization_id: organization.id), context: context)
  end

  context "with employees" do
    let!(:employees) do
      create(:department, organization: organization, name: "Finance")
      [
        hire("47000.00", "PK", people, "active", 6),
        hire("40000.00", "PK", platform, "active", 5),
        hire("52000.00", "PK", platform, "inactive", 4),
        hire("90000.00", "GB", people, "active", 3),
        hire("0.00", "GB", nil, "terminated", 2),
        hire("61000.01", "US", platform, "active", 1)
      ]
    end

    before do
      other = create(:organization, status: "active")
      create(:employee, organization: other, country_code: "FR", annual_gross_base_salary: "999999.00",
        department: create(:department, organization: other))
    end

    it "counts headcount, active headcount, countries, departments, and distributions without salary data" do
      expect(overview(workforce_only)).to eq(
        total_employees: 6, active_employees: 4, countries: 3, departments: 3,
        by_country: [
          { country_code: "PK", country_name: "Pakistan", employee_count: 3 },
          { country_code: "GB", country_name: "United Kingdom", employee_count: 2 },
          { country_code: "US", country_name: "United States", employee_count: 1 }
        ],
        by_department: [
          { department: { id: platform.id, name: "Platform" }, employee_count: 3 },
          { department: { id: people.id, name: "People" }, employee_count: 2 },
          { department: nil, employee_count: 1 }
        ]
      )
    end

    it "adds the five newest employees and the salary summary only with their permissions" do
      result = overview(everything)
      newest = employees.last

      expect(result[:recent_employees].map { |row| row[:id] }).to eq(employees.last(5).reverse.map(&:id))
      expect(result[:recent_employees].first).to eq(id: newest.id, full_name: "Person 1",
        job_title: { id: engineer.id, name: "Engineer" }, country_name: "United States", created_at: newest.created_at)
      expect(result[:compensation]).to eq(currency: "USD", total: "290000.01", average: "48333.34")
      expect(overview(context_with(%w[analytics.workforce.read employees.read]))).not_to have_key(:compensation)
      expect(overview(context_with(%w[analytics.workforce.read analytics.compensation.read])))
        .not_to have_key(:recent_employees)
    end

    it "runs a fixed number of queries however many employees exist" do
      count_queries = lambda do
        count = 0
        callback = ->(*, payload) { count += 1 unless payload[:name] == "SCHEMA" }
        ActiveSupport::Notifications.subscribed(callback, "sql.active_record") { overview(everything) }
        count
      end

      before_growth = count_queries.call
      10.times { |index| hire("30000.00", "DE", platform, "active", 10 + index) }

      expect(count_queries.call).to eq(before_growth)
      expect(before_growth).to eq(6)
    end
  end

  it "reports real zeros and a null salary summary for a new organization" do
    expect(overview(everything)).to eq(
      total_employees: 0, active_employees: 0, countries: 0, departments: 0, by_country: [], by_department: [],
      recent_employees: [], compensation: { currency: "USD", total: nil, average: nil }
    )
  end

  it "refuses callers without workforce analytics or a tenant" do
    expect { overview(context_with(%w[employees.read])) }.to raise_error(Pundit::NotAuthorizedError)
    expect { overview(context_with(%w[analytics.workforce.read], organization_id: nil)) }
      .to raise_error(Pundit::NotAuthorizedError)
  end
end
