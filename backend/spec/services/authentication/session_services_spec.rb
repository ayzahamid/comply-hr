require "rails_helper"

RSpec.describe "Authentication services" do
  include ActiveSupport::Testing::TimeHelpers

  describe "login" do
    it "authenticates a normalized address and starts an expiring session" do
      user = create(:user, email_address: "amina@example.test")
      freeze_time do
        session = Authentication::LoginService.call(email_address: " AMINA@example.test ", password: user.password)
        expect(session.reload).to have_attributes(user: user, expires_at: 12.hours.from_now, revoked_at: nil)
      end
    end

    it "accepts active verified platform accounts without a tenant" do
      user = create(:user, :platform)
      expect(Authentication::LoginService.call(email_address: user.email_address, password: user.password).user).to eq(user)
    end

    it "rejects unknown addresses, incorrect passwords and truncated bcrypt inputs without creating sessions" do
      user = create(:user, password: "a" * 72)
      expect {
        expect(Authentication::LoginService.call(email_address: "unknown@example.test", password: user.password)).to be_nil
        expect(Authentication::LoginService.call(email_address: user.email_address, password: "incorrect")).to be_nil
        expect(Authentication::LoginService.call(email_address: user.email_address, password: "a" * 73)).to be_nil
      }.not_to change(Session, :count)
    end

    it "does not start a session if the authenticated credential changed before the write" do
      user = create(:user)
      authenticated_snapshot = User.find(user.id)
      user.update!(password: "new-synthetic-password")
      allow(User).to receive(:authenticate_by).and_return(authenticated_snapshot)

      expect(Authentication::LoginService.call(email_address: user.email_address, password: "synthetic-password-04")).to be_nil
      expect(user.sessions).to be_empty
    end

    %w[pending rejected suspended].each do |status|
      it "rejects an otherwise eligible account in a #{status} organization" do
        user = create(:user, organization: create(:organization, status: status))
        expect(Authentication::LoginService.call(email_address: user.email_address, password: user.password)).to be_nil
        expect(user.sessions).to be_empty
      end
    end

    it "rejects inactive and unverified accounts" do
      [ create(:user, status: "inactive"), create(:user, status: "pending_verification", verified_at: nil) ].each do |user|
        expect(Authentication::LoginService.call(email_address: user.email_address, password: user.password)).to be_nil
        expect(user.sessions).to be_empty
      end
    end
  end

  describe "resolution and revocation" do
    let(:user) { create(:user) }
    let(:session) { user.sessions.create!(expires_at: 12.hours.from_now) }

    it "resolves a live session and rejects missing or expired sessions" do
      expect(Authentication::ResolveSessionService.call(session_id: session.id)).to eq(session)
      expect(Authentication::ResolveSessionService.call(session_id: nil)).to be_nil
      travel_to(session.reload.expires_at, with_usec: true) do
        expect(Authentication::ResolveSessionService.call(session_id: session.id)).to be_nil
      end
    end

    it "revokes a session on logout and remains idempotent" do
      Authentication::LogoutService.call(session_id: session.id)
      expect(session.reload.revoked_at).to be_present
      expect(Authentication::ResolveSessionService.call(session_id: session.id)).to be_nil
      expect { Authentication::LogoutService.call(session_id: session.id) }.not_to change { session.reload.revoked_at }
    end

    it "rejects and revokes a session after its account is deactivated" do
      session
      user.update!(status: "inactive")
      expect(Authentication::ResolveSessionService.call(session_id: session.id)).to be_nil
      expect(session.reload.revoked_at).to be_present
    end

    it "does not revive an existing session when its organization is reactivated" do
      organization = create(:organization, :with_initial_admin, status: "active")
      session = organization.initial_admin.sessions.create!(expires_at: 12.hours.from_now)
      travel 1.minute do
        Organizations::SuspendService.call(organization_id: organization.id)
        Organizations::ReactivateService.call(organization_id: organization.id)
        expect(Authentication::ResolveSessionService.call(session_id: session.id)).to be_nil
      end
    end
  end
end
