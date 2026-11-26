require "rails_helper"

RSpec.describe Compensation::AnalyticsService, type: :service do
  let(:organization) { create(:organization, status: "active") }
  let(:engineer) { create(:job_title, organization: organization, name: "Engineer") }
  let(:analyst) { create(:job_title, organization: organization, name: "Analyst") }
  let(:platform) { create(:department, organization: organization, name: "Platform") }
  let(:people) { create(:department, organization: organization, name: "People") }
  let(:context) { context_with(%w[compensation.read analytics.compensation.read]) }

  def context_with(permissions, organization_id: organization.id)
    Struct.new(:organization_id, :permissions).new(organization_id, permissions)
  end

  def hire(salary, country_code: "PK", job_title: engineer, department: platform, employment_type: "full_time",
    employment_status: "active", organization: self.organization)
    create(:employee, organization: organization, annual_gross_base_salary: salary, country_code: country_code,
      job_title: job_title, department: department, employment_type: employment_type,
      employment_status: employment_status)
  end

  def analyze(context = self.context, **params)
    described_class.call(scope: Employee.where(organization_id: organization.id), context: context,
      params: params.transform_keys(&:to_s))
  end

  def summary(result)
    result.slice(:employee_count, :minimum, :maximum, :average, :median, :total)
  end

  def expect_invalid(**params)
    expect { analyze(**params) }.to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("validation_failed") }
  end

  context "with a mixed population" do
    before do
      hire("40000.00")
      hire("52000.00")
      hire("0.00", job_title: analyst, department: people, employment_type: "part_time", employment_status: "inactive")
      hire("90000.00", country_code: "GB")
      hire("61000.01", country_code: "GB", job_title: analyst, department: nil, employment_type: "contractor",
        employment_status: "terminated")
      hire("47000.00", department: people)
      hire("48000.00", employment_type: "part_time")
      hire("49000.00", employment_status: "inactive")
      other = create(:organization, status: "active")
      hire("999999.00", organization: other, job_title: create(:job_title, organization: other),
        department: create(:department, organization: other))
    end

    it "summarizes every employment status of the tenant, counting a recorded zero salary" do
      result = analyze

      expect(result[:currency]).to eq("USD")
      expect(summary(result)).to eq(employee_count: 8, minimum: "0.00", maximum: "90000.00", average: "48375.00",
        median: "48500.00", total: "387000.01")
    end

    it "groups salaries into readable equal-width buckets with a closed last bound" do
      distribution = analyze[:distribution]

      expect(distribution).to eq([
        { lower: "0.00", upper: "10000.00", count: 1 },
        { lower: "10000.00", upper: "20000.00", count: 0 },
        { lower: "20000.00", upper: "30000.00", count: 0 },
        { lower: "30000.00", upper: "40000.00", count: 0 },
        { lower: "40000.00", upper: "50000.00", count: 4 },
        { lower: "50000.00", upper: "60000.00", count: 1 },
        { lower: "60000.00", upper: "70000.00", count: 1 },
        { lower: "70000.00", upper: "80000.00", count: 0 },
        { lower: "80000.00", upper: "90000.00", count: 1 }
      ])
      expect(distribution.sum { |bucket| bucket[:count] }).to eq(8)
    end

    it "ranks countries and job titles by average salary rounded half-up" do
      result = analyze

      expect(result[:by_country]).to eq([
        { country_code: "GB", country_name: "United Kingdom", employee_count: 2, average: "75500.01" },
        { country_code: "PK", country_name: "Pakistan", employee_count: 6, average: "39333.33" }
      ])
      expect(result[:by_job_title]).to eq([
        { job_title: { id: engineer.id, name: "Engineer" }, employee_count: 6, average: "54333.33" },
        { job_title: { id: analyst.id, name: "Analyst" }, employee_count: 2, average: "30500.01" }
      ])
    end

    it "answers a country question with the minimum, maximum, average, and even-count median" do
      expect(summary(analyze(country_code: "pk"))).to eq(employee_count: 6, minimum: "0.00", maximum: "52000.00",
        average: "39333.33", median: "47500.00", total: "236000.00")
    end

    it "answers a job title within a country with an odd-count median" do
      result = analyze(country_code: "PK", job_title_id: engineer.id.to_s)

      expect(summary(result)).to eq(employee_count: 5, minimum: "40000.00", maximum: "52000.00", average: "47200.00",
        median: "48000.00", total: "236000.00")
      expect(result[:distribution]).to eq([
        { lower: "40000.00", upper: "42000.00", count: 1 },
        { lower: "42000.00", upper: "44000.00", count: 0 },
        { lower: "44000.00", upper: "46000.00", count: 0 },
        { lower: "46000.00", upper: "48000.00", count: 1 },
        { lower: "48000.00", upper: "50000.00", count: 2 },
        { lower: "50000.00", upper: "52000.00", count: 1 }
      ])
    end

    it "combines every filter with AND" do
      result = analyze(country_code: "PK", job_title_id: engineer.id.to_s, department_id: platform.id.to_s,
        employment_type: "full_time", employment_status: "active")

      expect(summary(result)).to eq(employee_count: 2, minimum: "40000.00", maximum: "52000.00", average: "46000.00",
        median: "46000.00", total: "92000.00")
      expect(result[:by_country]).to eq([
        { country_code: "PK", country_name: "Pakistan", employee_count: 2, average: "46000.00" }
      ])
    end

    it "returns null measures and empty arrays when nothing matches" do
      expect(analyze(country_code: "FR", employment_status: "")).to eq(currency: "USD", employee_count: 0, minimum: nil,
        maximum: nil, average: nil, median: nil, total: nil, distribution: [], by_country: [], by_job_title: [])
    end

    it "runs a fixed number of queries however many employees match" do
      queries = ->(**params) do
        count = 0
        callback = ->(*, payload) { count += 1 unless payload[:name] == "SCHEMA" }
        ActiveSupport::Notifications.subscribed(callback, "sql.active_record") { analyze(**params) }
        count
      end

      before_growth = queries.call
      12.times { |index| hire("#{30_000 + index}.00", country_code: "DE") }

      expect(queries.call).to eq(before_growth)
      expect(before_growth).to eq(5)
      expect(queries.call(job_title_id: engineer.id.to_s)).to eq(6)
    end
  end

  it "uses the median of tied salaries and orders tied averages by name" do
    zoologist = create(:job_title, organization: organization, name: "Zoologist")
    hire("50000.00", country_code: "DE", job_title: zoologist)
    hire("50000.00", country_code: "DE", job_title: zoologist)
    hire("60000.00", country_code: "AT", job_title: analyst)
    hire("40000.00", country_code: "AT", job_title: analyst)

    result = analyze(country_code: "")

    expect(result[:median]).to eq("50000.00")
    expect(result[:by_country].map { |row| [ row[:country_name], row[:average] ] })
      .to eq([ [ "Austria", "50000.00" ], [ "Germany", "50000.00" ] ])
    expect(result[:by_job_title].map { |row| [ row[:job_title][:name], row[:average] ] })
      .to eq([ [ "Analyst", "50000.00" ], [ "Zoologist", "50000.00" ] ])
  end

  it "keeps the top 10 countries by average" do
    %w[AT BE CH DE DK ES FI FR GB IE IT].each_with_index { |code, index| hire("#{10_000 * (index + 1)}.00", country_code: code) }

    expect(analyze[:by_country].map { |row| row[:country_code] }).to eq(%w[IT IE GB FR FI ES DK DE CH BE])
  end

  it "rounds a half-cent average up once" do
    hire("0.01")
    hire("0.00")

    expect(summary(analyze)).to eq(employee_count: 2, minimum: "0.00", maximum: "0.01", average: "0.01",
      median: "0.01", total: "0.01")
    expect(analyze[:distribution]).to eq([ { lower: "0.00", upper: "0.01", count: 2 } ])
  end

  it "uses one bucket for a single distinct salary" do
    3.times { hire("50000.00") }

    expect(analyze[:distribution]).to eq([ { lower: "50000.00", upper: "50000.00", count: 3 } ])
  end

  it "reports a zero-decimal currency without fractional digits" do
    organization.update!(reporting_currency: "JPY")
    hire("1000000")
    hire("1000001")

    result = analyze

    expect(summary(result)).to eq(employee_count: 2, minimum: "1000000", maximum: "1000001", average: "1000001",
      median: "1000001", total: "2000001")
    expect(result[:currency]).to eq("JPY")
    expect(result[:distribution]).to eq([ { lower: "1000000", upper: "1000001", count: 2 } ])
    expect(result[:by_country].first[:average]).to eq("1000001")
  end

  it "rejects unknown, malformed, missing, and foreign filters" do
    foreign = create(:job_title)

    expect_invalid(job_title_id: foreign.id.to_s)
    expect_invalid(department_id: create(:department).id.to_s)
    expect_invalid(job_title_id: "999999999")
    expect_invalid(job_title_id: "1 OR 1=1")
    expect_invalid(country_code: "ZZ")
    expect_invalid(employment_type: "volunteer")
    expect_invalid(employment_status: "retired")
    expect_invalid(salary: "1")
    expect { analyze(country_code: [ "PK" ]) }.to raise_error(Authorization::ChangeError)
  end

  it "refuses callers without compensation analytics or a tenant" do
    expect { analyze(context_with(%w[compensation.read])) }.to raise_error(Pundit::NotAuthorizedError)
    expect { analyze(context_with(%w[analytics.compensation.read], organization_id: nil)) }
      .to raise_error(Pundit::NotAuthorizedError)
  end
end
