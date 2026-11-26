require "rails_helper"

RSpec.describe "Organization invitations", type: :request do
  include ActiveJob::TestHelper
  include ActiveSupport::Testing::TimeHelpers

  let(:organization) { tenant }
  let(:admin_role) { organization.roles.find_by!(system_key: Role::ADMIN_KEY) }
  let(:generalist_role) { organization.roles.find_by!(system_key: "hr_generalist") }
  let!(:admin) { create(:user, organization: organization, role: admin_role) }
  let(:password) { "synthetic-invitee-password" }

  before { Rails.cache.clear }

  it "issues a normalized pending invitation, audits it, and mails a fragment link after commit" do
    sign_in(admin)
    perform_enqueued_jobs do
      write(:post, "/api/v1/invitations", email_address: " New.Member@Example.TEST ", role_id: generalist_role.id)
    end

    expect(response).to have_http_status(:created)
    invitation = Invitation.sole
    expect(invitation).to have_attributes(organization_id: organization.id, email_address: "new.member@example.test",
      role_id: generalist_role.id, invited_by_id: admin.id, status: "pending", issue_version: 1)
    expect(invitation.expires_at).to be_within(1.minute).of(72.hours.from_now)
    expect(data).to include("id" => invitation.id, "email_address" => "new.member@example.test", "status" => "pending",
      "role" => { "id" => generalist_role.id, "name" => "HR Generalist" })
    expect(response.body).not_to include("token")
    expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "invitations.created",
      actor_id: admin.id, resource_type: "Invitation", resource_id: invitation.id,
      metadata: { "role_id" => generalist_role.id, "after" => "pending" })
    mail = ActionMailer::Base.deliveries.sole
    expect(mail.to).to eq([ "new.member@example.test" ])
    expect(mail.subject).to eq("Join #{organization.name} on ComplyHR")
    expect(mail.text_part.decoded).to match(%r{/accept-invitation#token=\S+})
    expect(User.exists?(email_address: "new.member@example.test")).to be(false)
  end

  it "rejects duplicates, existing accounts, foreign roles, invalid input, and non-administrators" do
    sign_in(admin)
    write(:post, "/api/v1/invitations", email_address: "member@example.test", role_id: generalist_role.id)
    expect(response).to have_http_status(:created)
    write(:post, "/api/v1/invitations", email_address: "MEMBER@example.test", role_id: generalist_role.id)
    expect(response).to have_http_status(:conflict)
    expect(error_code).to eq("invitation_pending")

    member = create(:user, organization: organization, role: generalist_role)
    other_tenant = tenant
    outsider = create(:user, organization: other_tenant)
    responses = [ member, outsider ].map do |user|
      write(:post, "/api/v1/invitations", email_address: user.email_address, role_id: generalist_role.id)
      expect(response).to have_http_status(:unprocessable_content)
      response.parsed_body.fetch("error").except("request_id")
    end
    expect(responses.uniq.size).to eq(1)
    expect(responses.first.fetch("code")).to eq("email_unavailable")

    write(:post, "/api/v1/invitations", email_address: "foreign@example.test",
      role_id: other_tenant.roles.find_by!(system_key: "hr_generalist").id)
    expect(response).to have_http_status(:not_found)
    write(:post, "/api/v1/invitations", email_address: "not-an-email", role_id: generalist_role.id)
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body.dig("error", "fields")).to have_key("email_address")
    write(:post, "/api/v1/invitations", email_address: "x@example.test", role_id: generalist_role.id.to_s)
    expect(response).to have_http_status(:unprocessable_content)
    write(:post, "/api/v1/invitations", email_address: "x@example.test", role_id: generalist_role.id,
      organization_id: other_tenant.id)
    expect(response).to have_http_status(:unprocessable_content)

    sign_in(member)
    write(:post, "/api/v1/invitations", email_address: "y@example.test", role_id: generalist_role.id)
    expect(response).to have_http_status(:forbidden)
    expect(Invitation.count).to eq(1)
  end

  it "lists outstanding invitations within the tenant and hides foreign invitation records" do
    pending_invitation = invite("listed@example.test")
    revoked = invite("revoked@example.test")
    revoked.update!(status: "revoked", revoked_at: Time.current)
    sign_in(admin)
    get "/api/v1/invitations"
    expect(response).to have_http_status(:ok)
    expect(data.map { |row| row.fetch("id") }).to eq([ pending_invitation.id ])
    expect(data.first.keys).to match_array(%w[id email_address role status expires_at created_at invited_by])
    expect(response.parsed_body.fetch("meta")).to include("total_count" => 1)

    other_tenant = tenant
    foreign_admin = create(:user, organization: other_tenant, role: other_tenant.roles.find_by!(system_key: Role::ADMIN_KEY))
    sign_in(foreign_admin)
    get "/api/v1/invitations"
    expect(data).to be_empty
    write(:post, "/api/v1/invitations/#{pending_invitation.id}/resend")
    expect(response).to have_http_status(:not_found)
    write(:delete, "/api/v1/invitations/#{pending_invitation.id}")
    expect(response).to have_http_status(:not_found)
    expect(pending_invitation.reload.status).to eq("pending")
  end

  it "previews and accepts a valid link once, creating a verified member with the stored role" do
    invitation = invite("joiner@example.test")
    token = invitation.generate_token_for(:acceptance)
    write(:post, "/api/v1/invitation_acceptance/preview", token: token)
    expect(response).to have_http_status(:ok)
    expect(data).to eq("organization" => { "name" => organization.name }, "email_address" => "joiner@example.test",
      "role" => { "name" => "HR Generalist" })

    write(:post, "/api/v1/invitation_acceptance", acceptance(token).merge(email_address: "other@example.test"))
    expect(response).to have_http_status(:unprocessable_content)
    write(:post, "/api/v1/invitation_acceptance", acceptance(token).merge(password_confirmation: "mismatch"))
    expect(response.parsed_body.dig("error", "fields")).to have_key("password_confirmation")
    expect(User.exists?(email_address: "joiner@example.test")).to be(false)

    write(:post, "/api/v1/invitation_acceptance", acceptance(token))
    expect(response).to have_http_status(:no_content)
    user = User.find_by!(email_address: "joiner@example.test")
    expect(user).to have_attributes(organization_id: organization.id, role_id: generalist_role.id, status: "active",
      account_scope: "organization", first_name: "Sara", last_name: "Ali")
    expect(user.verified_at).to be_present
    expect(invitation.reload).to have_attributes(status: "accepted", accepted_user_id: user.id)
    expect(invitation.accepted_at).to be_present
    expect(AuditLog.where(action: "invitations.accepted").sole).to have_attributes(actor_id: user.id,
      organization_id: organization.id, metadata: { "before" => "pending", "after" => "accepted" })
    get "/api/v1/me"
    expect(response).to have_http_status(:unauthorized)

    write(:post, "/api/v1/invitation_acceptance", acceptance(token))
    expect(error_code).to eq("token_invalid")
    write(:post, "/api/v1/invitation_acceptance/preview", token: token)
    expect(error_code).to eq("token_invalid")
    expect(AuditLog.where(action: "invitations.accepted").count).to eq(1)

    sign_in(user, password)
    expect(data.fetch("permissions")).to eq(Authorization::OrganizationGrants.role_keys(generalist_role).sort)
  end

  it "invalidates expired, revoked, and superseded links and limits resend requests" do
    expired = invite("expired@example.test")
    expired_token = expired.generate_token_for(:acceptance)
    travel 73.hours do
      write(:post, "/api/v1/invitation_acceptance", acceptance(expired_token))
      expect(error_code).to eq("token_invalid")
    end

    revoked = invite("revoked@example.test")
    revoked_token = revoked.generate_token_for(:acceptance)
    sign_in(admin)
    write(:delete, "/api/v1/invitations/#{revoked.id}")
    expect(response).to have_http_status(:no_content)
    expect(revoked.reload).to have_attributes(status: "revoked")
    write(:delete, "/api/v1/invitations/#{revoked.id}")
    expect(response).to have_http_status(:conflict)
    write(:post, "/api/v1/invitations/#{revoked.id}/resend")
    expect(response).to have_http_status(:conflict)

    resent = invite("resent@example.test")
    original_token = resent.generate_token_for(:acceptance)
    perform_enqueued_jobs { write(:post, "/api/v1/invitations/#{resent.id}/resend") }
    expect(response).to have_http_status(:ok)
    expect(resent.reload.issue_version).to eq(2)
    expect(ActionMailer::Base.deliveries.last.to).to eq([ "resent@example.test" ])
    2.times { write(:post, "/api/v1/invitations/#{resent.id}/resend") }
    write(:post, "/api/v1/invitations/#{resent.id}/resend")
    expect(response).to have_http_status(:too_many_requests)
    expect(AuditLog.for_organization(organization).where(action: "invitations.resent").pluck(:metadata).first)
      .to eq("before" => 1, "after" => 2)
    expect(AuditLog.for_organization(organization).where(action: "invitations.revoked").count).to eq(1)

    [ revoked_token, original_token ].each do |token|
      write(:post, "/api/v1/invitation_acceptance", acceptance(token))
      expect(error_code).to eq("token_invalid")
    end
    write(:post, "/api/v1/invitation_acceptance", acceptance(resent.reload.generate_token_for(:acceptance)))
    expect(response).to have_http_status(:no_content)
    expect(User.where(email_address: %w[expired@example.test revoked@example.test]).count).to eq(0)
    expect(AuditLog.where("metadata::text ILIKE ?", "%token%")).to be_empty
  end

  it "reissues after an elapsed or revoked invitation and keeps outstanding invitations unique per tenant" do
    elapsed = invite("again@example.test")
    sign_in(admin)
    travel 73.hours do
      sign_in(admin)
      write(:post, "/api/v1/invitations", email_address: "again@example.test", role_id: generalist_role.id)
      expect(response).to have_http_status(:created)
    end
    expect(elapsed.reload.status).to eq("expired")
    expect(Invitation.where(email_address: "again@example.test", status: "pending").count).to eq(1)
    expect do
      Invitation.new(organization: organization, role: generalist_role, invited_by: admin, email_address: "again@example.test",
        expires_at: 1.day.from_now).save!(validate: false)
    end.to raise_error(ActiveRecord::RecordNotUnique)
  end

  it "rechecks the inviter, organization, and current role grants at acceptance" do
    second_admin = create(:user, organization: organization, role: admin_role)
    stale = invite("stale@example.test", inviter: second_admin)
    second_admin.update!(status: "inactive")
    write(:post, "/api/v1/invitation_acceptance", acceptance(stale.generate_token_for(:acceptance)))
    expect(error_code).to eq("token_invalid")
    expect(stale.reload.status).to eq("pending")

    current = invite("current@example.test")
    Roles::SaveService.call(actor: admin, role_id: generalist_role.id, permission_keys: %w[employees.read])
    token = current.generate_token_for(:acceptance)
    organization.update!(status: "suspended")
    write(:post, "/api/v1/invitation_acceptance", acceptance(token))
    expect(error_code).to eq("token_invalid")
    organization.update!(status: "active")
    write(:post, "/api/v1/invitation_acceptance", acceptance(token))
    expect(response).to have_http_status(:no_content)
    expect(Authorization::ResolvePermissionsService.call(user: User.find_by!(email_address: "current@example.test")))
      .to eq(Set["employees.read"])
    expect(User.exists?(email_address: "stale@example.test")).to be(false)
  end

  it "blocks deleting a custom role that an outstanding invitation would assign" do
    role = Roles::SaveService.call(actor: admin, name: "Recruiter", permission_keys: %w[employees.read])
    invite("recruit@example.test", role: role)
    sign_in(admin)
    write(:delete, "/api/v1/roles/#{role.id}")
    expect(response).to have_http_status(:conflict)
    expect(error_code).to eq("role_in_use")
  end

  it "rolls back the invitation and its email when the audit write fails" do
    sign_in(admin)
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))
    expect do
      write(:post, "/api/v1/invitations", email_address: "rollback@example.test", role_id: generalist_role.id)
    end.not_to have_enqueued_mail
    expect(response).to have_http_status(:service_unavailable)
    expect(Invitation.count).to eq(0)
  end

  def tenant
    create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end

  def invite(address, inviter: admin, role: generalist_role)
    Invitations::CreateService.call(actor: inviter, email_address: address, role_id: role.id)
  end

  def acceptance(token)
    { token: token, first_name: "Sara", last_name: "Ali", password: password, password_confirmation: password }
  end

  def sign_in(user, secret = user.password)
    write(:post, "/api/v1/session", email_address: user.email_address, password: secret)
    expect(response).to have_http_status(:created)
  end

  def write(method, url, payload = {})
    get "/api/v1/csrf"
    public_send(method, url, params: payload, as: :json, headers: { "X-CSRF-Token" => data.fetch("csrf_token") })
  end

  def data
    response.parsed_body.fetch("data")
  end

  def error_code
    response.parsed_body.dig("error", "code")
  end
end
