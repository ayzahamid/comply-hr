# Fixed fixtures for the synthetic demo tenant. Salaries are annual USD benchmarks for the United States,
# scaled by a country factor. Each job title lists the countries where the demo company hires for it.
module Demo::Catalog
  ORGANIZATION = {
    slug: "complyhr-demo", name: "ComplyHR Demo", industry: "Technology", country_code: "US", reporting_currency: "USD"
  }.freeze
  EMAIL_DOMAIN = "complyhr-demo.example".freeze
  CODE_PREFIX = "SEED-".freeze

  DEPARTMENTS = [
    "Engineering", "Product", "Design", "Sales", "Marketing", "Customer Success", "Finance", "People",
    "Operations", "Legal"
  ].freeze

  # code => [hiring weight, salary factor relative to the United States]
  COUNTRIES = {
    "US" => [ 26, 1.00 ], "GB" => [ 10, 0.78 ], "DE" => [ 8, 0.80 ], "CA" => [ 7, 0.82 ], "NL" => [ 4, 0.80 ],
    "IE" => [ 3, 0.82 ], "FR" => [ 4, 0.72 ], "ES" => [ 3, 0.58 ], "PL" => [ 5, 0.45 ], "IN" => [ 10, 0.26 ],
    "PK" => [ 8, 0.16 ], "PH" => [ 4, 0.20 ], "BR" => [ 3, 0.36 ], "MX" => [ 3, 0.36 ], "AU" => [ 4, 0.85 ],
    "SG" => [ 3, 0.85 ], "AE" => [ 2, 0.75 ], "JP" => [ 3, 0.62 ]
  }.freeze

  ENGINEERING_HUBS = %w[US GB DE CA NL IE ES PL IN PK BR MX].freeze
  SALES_MARKETS = %w[US GB DE CA NL IE FR ES BR MX AU SG AE JP].freeze
  SUPPORT_CENTERS = %w[US GB IE PL IN PK PH MX BR].freeze
  CORPORATE_OFFICES = %w[US GB DE CA NL IE SG IN PK].freeze

  JOB_TITLES = {
    "Software Engineer" => { department: "Engineering", salary: 125_000, weight: 18, countries: ENGINEERING_HUBS },
    "Senior Software Engineer" => { department: "Engineering", salary: 165_000, weight: 9, countries: ENGINEERING_HUBS },
    "Engineering Manager" => { department: "Engineering", salary: 190_000, weight: 3, countries: ENGINEERING_HUBS },
    "QA Engineer" => { department: "Engineering", salary: 95_000, weight: 4, countries: ENGINEERING_HUBS },
    "DevOps Engineer" => { department: "Engineering", salary: 140_000, weight: 3, countries: ENGINEERING_HUBS },
    "Data Analyst" => { department: "Product", salary: 92_000, weight: 4, countries: ENGINEERING_HUBS },
    "Product Manager" => { department: "Product", salary: 150_000, weight: 4, countries: %w[US GB DE CA NL IE PL IN] },
    "Product Designer" => { department: "Design", salary: 118_000, weight: 4, countries: %w[US GB DE CA NL ES PL IN BR] },
    "Account Executive" => { department: "Sales", salary: 100_000, weight: 7, countries: SALES_MARKETS },
    "Sales Development Representative" => { department: "Sales", salary: 62_000, weight: 6, countries: SALES_MARKETS },
    "Marketing Specialist" => { department: "Marketing", salary: 74_000, weight: 5, countries: SALES_MARKETS },
    "Customer Success Manager" => { department: "Customer Success", salary: 82_000, weight: 6, countries: SALES_MARKETS },
    "Support Specialist" => { department: "Customer Success", salary: 52_000, weight: 9, countries: SUPPORT_CENTERS },
    "Financial Analyst" => { department: "Finance", salary: 88_000, weight: 3, countries: CORPORATE_OFFICES },
    "Accountant" => { department: "Finance", salary: 72_000, weight: 3, countries: CORPORATE_OFFICES },
    "HR Generalist" => { department: "People", salary: 70_000, weight: 3, countries: CORPORATE_OFFICES },
    "Recruiter" => { department: "People", salary: 68_000, weight: 3, countries: CORPORATE_OFFICES },
    "Operations Coordinator" => { department: "Operations", salary: 56_000, weight: 4, countries: COUNTRIES.keys },
    "Legal Counsel" => { department: "Legal", salary: 160_000, weight: 1, countries: %w[US GB DE SG] }
  }.freeze

  # value => [weight, salary factor]
  EMPLOYMENT_TYPES = {
    "full_time" => [ 80, 1.00 ], "part_time" => [ 8, 0.55 ], "contractor" => [ 9, 1.12 ], "temporary" => [ 3, 0.85 ]
  }.freeze
  EMPLOYMENT_STATUSES = { "active" => 88, "inactive" => 5, "terminated" => 7 }.freeze
end
