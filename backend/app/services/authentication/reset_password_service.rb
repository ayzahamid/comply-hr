class Authentication::ResetPasswordService < ApplicationService
  def call(token:, password:, password_confirmation:)
    reject_input! unless filled_in?(password) && filled_in?(password_confirmation)
    return unless Authentication::CredentialToken.well_formed?(token)

    candidate = User.find_by_password_reset_token(token)
    return unless candidate&.password_recovery_available?

    User.transaction(requires_new: true) do
      organization = Organization.lock.find_by(id: candidate.organization_id) if candidate.organization_id
      scope = organization ? organization.users : User.account_platform
      user = scope.lock.find_by_token_for(:password_reset, token)
      next unless user&.password_recovery_available?

      user.update!(password: password, password_confirmation: password_confirmation)
      Authentication::RevokeSessionsService.call(scope: user.sessions)
      Audit::RecordService.call(action: "users.password_reset", resource: user, actor: user, organization: organization)
      user
    end
  end

  private

  def filled_in?(value)
    value.is_a?(String) && value.present?
  end
end
