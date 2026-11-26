require "rails_helper"

RSpec.describe User do
  it "persists normalized email and a password digest" do
    user = create(:user, email_address: " AMINA@Example.Test ")

    expect(user.reload.email_address).to eq("amina@example.test")
    expect(user.password_digest).not_to eq("synthetic-password-04")
    expect(user.authenticate("synthetic-password-04")).to eq(user)
    expect(user.authenticate("incorrect")).to be(false)
  end

  it "enforces required identity and verification fields" do
    user = build(:user, first_name: "", last_name: "", email_address: "", password: nil, verified_at: nil)
    expect(user).not_to be_valid
    expect(user.errors.attribute_names).to include(:first_name, :last_name, :email_address, :password, :verified_at)
  end

  it "rejects a duplicate normalized email across organizations" do
    create(:user, email_address: "amina@example.test")
    expect(build(:user, email_address: " AMINA@example.test ")).not_to be_valid
  end

  it "rejects short passwords and passwords exceeding bcrypt's byte limit" do
    [ "short", "é" * 37 ].each do |password|
      user = build(:user, password: password)
      expect(user).not_to be_valid
      expect(user.errors[:password]).to be_present
    end
  end

  it "validates status and ownership for both account scopes" do
    expect(build(:user, status: "unknown")).not_to be_valid
    expect(build(:user, organization: nil)).not_to be_valid
    expect(build(:user, :platform, organization: build(:organization))).not_to be_valid
    expect(build(:user, :platform)).to be_valid
    expect(build(:user, status: "pending_verification", verified_at: nil)).to be_valid
  end
end
