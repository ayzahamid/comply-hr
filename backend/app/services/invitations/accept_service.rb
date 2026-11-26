class Invitations::AcceptService < ApplicationService
  # Returns the new member, or nil when the link, inviter, organization, or role grant is no longer valid.
  def call(token:, first_name:, last_name:, password:, password_confirmation:)
    reject_input! unless [ token, first_name, last_name, password, password_confirmation ].all?(String)
    return unless Authentication::CredentialToken.well_formed?(token)

    candidate = Invitation.includes(:invited_by).find_by_token_for(:acceptance, token)
    return unless candidate&.usable?

    # The inviter's current eligibility and grants decide acceptance, so stale invitations cannot grant access.
    Authorization::AccessChangeService.call(actor: candidate.invited_by, permission: "users.invite") do |organization, delegation|
      invitation = organization.invitations.lock.find_by_token_for(:acceptance, token)
      next unless invitation&.usable?

      delegation.require_keys!(Authorization::OrganizationGrants.role_keys(invitation.role))
      user = organization.users.create!(first_name: first_name, last_name: last_name,
        email_address: invitation.email_address, password: password, password_confirmation: password_confirmation,
        role: invitation.role, account_scope: "organization", status: "active", verified_at: Time.current)
      invitation.update!(status: "accepted", accepted_at: Time.current, accepted_user: user)
      Audit::RecordService.call(action: "invitations.accepted", resource: invitation, organization: organization,
        actor: user, metadata: { before: "pending", after: "accepted" })
      user
    end
  rescue Pundit::NotAuthorizedError, ActiveRecord::RecordNotUnique
    nil
  rescue ActiveRecord::RecordInvalid => error
    errors = error.record.errors
    raise unless error.record.is_a?(User) && errors.delete(:email_address, :taken) && errors.empty?
  end
end
