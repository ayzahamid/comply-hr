require "rails_helper"

RSpec.describe Users::ListService do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:generalist) { organization.roles.find_by!(system_key: "hr_generalist") }
  let(:scope) { User.where(organization_id: organization.id, account_scope: "organization") }

  def list(filters)
    described_class.call(scope: scope, organization_id: organization.id, filters: filters)
  end

  it "rejects unsupported filter, sort, and page values with the validation error" do
    foreign_role = create(:organization).roles.create!(name: "Foreign")
    [ { q: "a" * 151 }, { status: "deleted" }, { sort: "password_digest" }, { direction: "sideways" },
      { role_id: foreign_role.id.to_s }, { page: "0" }, { page: "abc" }, { per_page: "101" } ].each do |filters|
      expect { list(filters) }.to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("validation_failed") }
    end
  end

  it "filters, sorts, and paginates, ignoring a role ID that is not a whole number" do
    zara = create(:user, organization: organization, role: generalist, first_name: "Zara", email_address: "zara@list.example.test")
    create(:user, organization: organization, role: nil, first_name: "Omar", status: "inactive")
    adam = create(:user, organization: organization, role: generalist, first_name: "Adam")

    result = list(role_id: generalist.id.to_s, sort: "name", direction: "desc", per_page: "1", page: "2")
    expect(result.records).to eq([ adam ])
    expect([ result.page, result.per_page, result.total_count, result.total_pages ]).to eq([ 2, 1, 2, 2 ])
    expect(list(q: " zara@LIST ", role_id: "abc").records).to eq([ zara ])
    expect(list(status: "").total_count).to eq(3)
  end
end
