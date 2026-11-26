FactoryBot.define do
  factory :organization do
    name { "ComplyHR Demo" }
    industry { "Technology" }
    country_code { "PK" }

    trait :with_initial_admin do
      after(:create) do |organization|
        Roles::ProvisionDefaultsService.call(organization: organization)
        admin = create(:user, organization: organization, role: organization.roles.find_by!(system_key: Role::ADMIN_KEY))
        organization.update!(initial_admin: admin)
      end
    end
  end
end
