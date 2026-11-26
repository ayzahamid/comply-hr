require "rails_helper"

RSpec.describe Organizations::ListService do
  it "searches by name and status and rejects unsupported filter values" do
    pending_match = create(:organization, name: "Harbor Pending", status: "pending")
    create(:organization, name: "Harbor Active", status: "active")

    result = described_class.call(scope: Organization.all, filters: { q: "harbor", status: "pending" })
    expect(result.records).to eq([ pending_match ])
    [ { status: "archived" }, { q: [ "harbor" ] }, { per_page: "0" } ].each do |filters|
      expect { described_class.call(scope: Organization.all, filters: filters) }.to raise_error(Authorization::ChangeError)
    end
  end
end
