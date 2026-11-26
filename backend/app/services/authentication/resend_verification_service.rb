class Authentication::ResendVerificationService < ApplicationService
  def call(user:)
    return false unless Authentication::OnboardingState.for(user)&.fetch(:can_resend_verification)

    ActiveRecord.after_all_transactions_commit do
      OnboardingMailer.with(user_id: user.id).verification.deliver_later
    end
    true
  end
end
