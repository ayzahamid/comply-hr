require "rails_helper"

RSpec.describe Classifications::ListService, type: :service do
  let(:organization) { create(:organization, status: "active") }

  it "lists every tenant row by name and ID with its employee count" do
    engineering = create(:department, organization: organization, name: "Engineering")
    finance = create(:department, organization: organization, name: "Finance")
    create(:department, name: "Foreign")
    title = create(:job_title, organization: organization, name: "Analyst")
    create_list(:employee, 2, organization: organization, job_title: title, department: finance)
    create(:employee, organization: organization, job_title: title)

    departments = described_class.call(scope: Department.where(organization: organization))
    titles = described_class.call(scope: JobTitle.where(organization: organization))

    expect(departments.map { |row| [ row.id, row.name, row.employee_count ] })
      .to eq([ [ engineering.id, "Engineering", 0 ], [ finance.id, "Finance", 2 ] ])
    expect(titles.map { |row| [ row.name, row.employee_count ] }).to eq([ [ "Analyst", 3 ] ])
  end
end
