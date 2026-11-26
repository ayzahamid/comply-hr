class Invitations::RevokeService < ApplicationService
  def call(actor:, invitation_id:)
    Authorization::AccessChangeService.call(actor: actor, permission: "users.invite") do |organization, delegation|
      invitation = organization.invitations.lock.find(invitation_id)
      unless invitation.pending?
        raise Authorization::ChangeError.new("invalid_transition", "Only outstanding invitations can be revoked.")
      end

      invitation.update!(status: "revoked", revoked_at: Time.current)
      Audit::RecordService.call(action: "invitations.revoked", resource: invitation, organization: organization,
        actor: delegation.actor, metadata: { before: "pending", after: "revoked" })
      invitation
    end
  end
end
