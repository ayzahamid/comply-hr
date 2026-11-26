FactoryBot.define do
  factory :department do
    organization { association(:organization, status: "active") }
    sequence(:name) { |n| "Department #{n}" }
  end

  factory :job_title do
    organization { association(:organization, status: "active") }
    sequence(:name) { |n| "Job Title #{n}" }
  end
end
