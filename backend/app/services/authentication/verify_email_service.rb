class Authentication::VerifyEmailService < ApplicationService
  def call(token:)
    return unless Authentication::CredentialToken.well_formed?(token)

    candidate = User.find_by_token_for(:email_verification, token)
    return unless candidate&.awaiting_email_verification? && candidate.organization_id

    Organization.transaction(requires_new: true) do
      organization = Organization.lock.find(candidate.organization_id)
      user = organization.users.lock.find_by_token_for(:email_verification, token)
      next unless user&.awaiting_email_verification? && %w[pending active].include?(organization.status)

      user.update!(verified_at: Time.current, status: "active")
      Audit::RecordService.call(action: "users.email_verified", actor: user, resource: user,
        organization: organization, metadata: { before: "pending_verification", after: "active" })
      if organization.status == "pending" && organization.initial_admin_id == user.id
        ActiveRecord.after_all_transactions_commit do
          User.account_platform.active.where.not(verified_at: nil).find_each do |reviewer|
            OnboardingMailer.with(user_id: user.id, reviewer_id: reviewer.id).review_requested.deliver_later
          end
        end
      end
      user
    end
  end
end
