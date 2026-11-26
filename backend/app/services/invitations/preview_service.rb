class Invitations::PreviewService < ApplicationService
  # Returns the invitation behind a usable link into an active organization, or nil.
  def call(token:)
    return unless Authentication::CredentialToken.well_formed?(token)

    invitation = Invitation.includes(:organization, :role).find_by_token_for(:acceptance, token)
    invitation if invitation&.usable? && invitation.organization.status == "active"
  end
end
