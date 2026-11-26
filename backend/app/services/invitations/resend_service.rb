class Invitations::ResendService < ApplicationService
  def call(actor:, invitation_id:)
    Authorization::AccessChangeService.call(actor: actor, permission: "users.invite") do |organization, delegation|
      invitation = organization.invitations.lock.find(invitation_id)
      unless invitation.pending?
        raise Authorization::ChangeError.new("invalid_transition", "Only outstanding invitations can be resent.")
      end

      delegation.require_keys!(Authorization::OrganizationGrants.role_keys(invitation.role))
      Invitations::Delivery.ensure_available!(invitation.email_address)
      before = invitation.issue_version
      invitation.update!(issue_version: before + 1, expires_at: Invitation::EXPIRES_IN.from_now,
        invited_by: delegation.actor)
      Audit::RecordService.call(action: "invitations.resent", resource: invitation, organization: organization,
        actor: delegation.actor, metadata: { before: before, after: invitation.issue_version })
      Invitations::Delivery.schedule(invitation)
      invitation
    end
  end
end
