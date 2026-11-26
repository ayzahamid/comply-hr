class InvitationSerializer
  def self.call(invitation)
    inviter = invitation.invited_by
    {
      id: invitation.id,
      email_address: invitation.email_address,
      role: { id: invitation.role.id, name: invitation.role.name },
      status: invitation.pending? && invitation.elapsed? ? "expired" : invitation.status,
      expires_at: invitation.expires_at,
      created_at: invitation.created_at,
      invited_by: { first_name: inviter.first_name, last_name: inviter.last_name }
    }
  end
end
