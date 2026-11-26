require "rails_helper"

RSpec.describe "Parameter log filtering" do
  it "filters salary amounts and employee names from logged parameters" do
    filter = ActiveSupport::ParameterFilter.new(Rails.application.config.filter_parameters)

    filtered = filter.filter(
      "employee" => { "annual_gross_base_salary" => "85000.00", "first_name" => "Ada", "last_name" => "Lovelace",
        "country_code" => "PK" }
    )

    expect(filtered.fetch("employee")).to eq(
      "annual_gross_base_salary" => "[FILTERED]", "first_name" => "[FILTERED]", "last_name" => "[FILTERED]",
      "country_code" => "PK"
    )
  end
end
