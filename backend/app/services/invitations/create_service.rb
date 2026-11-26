class Invitations::CreateService < ApplicationService
  def call(actor:, email_address:, role_id:)
    reject_input! unless email_address.is_a?(String) && email_address.bytesize <= 254
    reject_input! unless role_id.is_a?(Integer) && role_id.positive?

    Authorization::AccessChangeService.call(actor: actor, permission: "users.invite") do |organization, delegation|
      role = organization.roles.find(role_id)
      delegation.require_keys!(Authorization::OrganizationGrants.role_keys(role))
      email = Invitation.normalize_value_for(:email_address, email_address)
      Invitations::Delivery.ensure_available!(email)

      outstanding = organization.invitations.lock.find_by(email_address: email, status: "pending")
      if outstanding&.elapsed?
        outstanding.update!(status: "expired")
      elsif outstanding
        raise Authorization::ChangeError.new("invitation_pending",
          "An invitation is already outstanding for this email address. Resend it instead.")
      end

      invitation = organization.invitations.create!(role: role, invited_by: delegation.actor, email_address: email,
        expires_at: Invitation::EXPIRES_IN.from_now)
      Audit::RecordService.call(action: "invitations.created", resource: invitation, organization: organization,
        actor: delegation.actor, metadata: { role_id: role.id, after: "pending" })
      Invitations::Delivery.schedule(invitation)
      invitation
    end
  end
end
