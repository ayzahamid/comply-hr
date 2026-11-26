FactoryBot.define do
  factory :user do
    organization { association(:organization, status: "active") }
    first_name { "Amina" }
    last_name { "Khan" }
    sequence(:email_address) { |n| "amina-#{n}@example.test" }
    password { "synthetic-password-04" }
    status { "active" }
    verified_at { Time.current }

    trait :platform do
      organization { nil }
      account_scope { "platform" }
    end
  end
end
