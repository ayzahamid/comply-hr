FactoryBot.define do
  factory :employee do
    organization { association(:organization, status: "active") }
    job_title { association(:job_title, organization: organization) }
    sequence(:employee_code) { |n| format("EMP-%04d", n) }
    first_name { "Sara" }
    last_name { "Malik" }
    country_code { "PK" }
    employment_type { "full_time" }
    annual_gross_base_salary { "85000.00" }
  end
end
