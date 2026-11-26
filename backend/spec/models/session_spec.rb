require "rails_helper"

RSpec.describe Session do
  it "persists ownership, metadata and absolute expiry" do
    user = create(:user)
    expiration = 12.hours.from_now.change(usec: 0)
    session = user.sessions.create!(expires_at: expiration, ip_address: "127.0.0.1", user_agent: "Test browser")

    expect(session.reload).to have_attributes(user: user, expires_at: expiration, user_agent: "Test browser", revoked_at: nil)
    expect(session.ip_address.to_s).to eq("127.0.0.1")
  end

  it "requires an owner and expiry" do
    expect(described_class.new).not_to be_valid
    expect(described_class.new(user: build(:user))).not_to be_valid
  end
end
