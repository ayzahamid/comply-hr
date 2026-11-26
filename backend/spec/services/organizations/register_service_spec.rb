require "rails_helper"

RSpec.describe "Registration slug retries" do
  it "retries a real unique-index collision with a fresh FriendlyId record" do
    occupied = create(:organization, name: "Beacon Logistics")
    attempts = 0
    allow(Organization).to receive(:create!).and_wrap_original do |create_record, attributes|
      attempts += 1
      if attempts == 1
        Organization.new(attributes.merge(slug: occupied.slug)).save!(validate: false)
      else
        create_record.call(attributes)
      end
    end

    tenant = Organizations::RegisterService.call(
      organization_attributes: { name: occupied.name, industry: "Logistics", country_code: "PK" },
      admin_attributes: { first_name: "Mira", last_name: "Khan", email_address: "slug@register.example.test",
                          password: "synthetic-onboarding-password", password_confirmation: "synthetic-onboarding-password" }
    )
    expect(attempts).to eq(2)
    expect(tenant.slug).not_to eq(occupied.slug)
    expect(tenant.users).to contain_exactly(tenant.initial_admin)
    expect(AuditLog.for_organization(tenant).count).to eq(1)
  end
end
