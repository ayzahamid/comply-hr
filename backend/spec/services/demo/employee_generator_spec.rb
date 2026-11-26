require "rails_helper"

RSpec.describe Demo::EmployeeGenerator do
  let(:names) { Demo::NameInput.load }
  let(:generator) { described_class.new(names: names) }
  let(:rows) { (1..described_class::COUNT).map { |number| generator.attributes_for(number) } }

  it "generates identical rows for the same inputs and seed regardless of generation order" do
    later = described_class.new(names: names).then { |other| [ other.attributes_for(7_777), other.attributes_for(1) ] }

    expect(later).to eq([ rows[7_776], rows[0] ])
    expect(described_class.new(names: names).attributes_for(10_000)).to eq(rows.last)
    expect(described_class.new(names: names, seed: described_class::SEED + 1).attributes_for(1).except(:employee_code))
      .not_to eq(rows.first.except(:employee_code))
    expect { generator.attributes_for(0) }.to raise_error(ArgumentError)
    expect { generator.attributes_for(10_001) }.to raise_error(ArgumentError)
  end

  it "produces 10,000 rows that satisfy the employee contract" do
    expect(rows.pluck(:employee_code)).to eq((1..10_000).map { |number| format("SEED-%05d", number) })
    expect(rows.pluck(:work_email).uniq.size).to eq(10_000)
    expect(rows.pluck(:first_name).to_set).to be_subset(names.first_names.to_set)
    expect(rows.pluck(:last_name).to_set).to be_subset(names.last_names.to_set)
    expect(rows.pluck(:first_name).uniq.size).to be > 450
    expect(rows.pluck(:last_name).uniq.size).to be > 360

    rows.each do |row|
      title = Demo::Catalog::JOB_TITLES.fetch(row[:job_title])
      expect(row[:work_email]).to match(URI::MailTo::EMAIL_REGEXP).and end_with("@complyhr-demo.example")
      expect(row[:country_code]).to be_in(title[:countries])
      expect(ISO3166::Country.codes).to include(row[:country_code])
      expect(row[:department]).to be_in([ title[:department], nil ])
      expect(row[:employment_type]).to be_in(%w[full_time part_time contractor temporary])
      expect(row[:employment_status]).to be_in(%w[active inactive terminated])
      expect(row[:hire_date]).to be_between(Date.new(2012, 1, 1), Date.new(2026, 10, 31))
      salary = row[:annual_gross_base_salary]
      expect(salary).to be_a(BigDecimal).and be_between(1, BigDecimal("999999999999.99"))
      expect(salary).to eq(salary.round(0))
    end
  end

  it "covers realistic country and job title intersections with meaningful salary variation" do
    average = lambda do |country, title|
      salaries = rows.select { |row| row[:country_code] == country && row[:job_title] == title }
        .pluck(:annual_gross_base_salary)
      expect(salaries.size).to be >= 50
      salaries.sum / salaries.size
    end

    expect(average.call("US", "Software Engineer")).to be > average.call("PK", "Software Engineer") * 3
    expect(average.call("US", "Senior Software Engineer")).to be > average.call("US", "Software Engineer")
    expect(average.call("IN", "Support Specialist")).to be < average.call("GB", "Support Specialist")
    expect(rows.pluck(:job_title).to_set).to eq(Demo::Catalog::JOB_TITLES.keys.to_set)
    expect(rows.pluck(:country_code).to_set).to eq(Demo::Catalog::COUNTRIES.keys.to_set)
    expect(rows.pluck(:employment_type).tally.keys).to contain_exactly("full_time", "part_time", "contractor", "temporary")
    expect(rows.pluck(:employment_status).tally.keys).to contain_exactly("active", "inactive", "terminated")
    expect(rows.count { |row| row[:department].nil? }).to be_between(100, 800)
    expect(rows.pluck(:annual_gross_base_salary).uniq.size).to be > 1_500
    expect(rows.none? { |row| row[:country_code] == "PK" && row[:job_title] == "Legal Counsel" }).to be(true)
  end
end
