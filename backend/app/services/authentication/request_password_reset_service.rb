class Authentication::RequestPasswordResetService < ApplicationService
  def call(email_address:)
    return unless email_address.is_a?(String) && email_address.bytesize <= 254

    user = User.find_by(email_address: email_address)
    return unless user&.password_recovery_available?

    ActiveRecord.after_all_transactions_commit do
      OnboardingMailer.with(user_id: user.id, account_version: user.updated_at.iso8601(6)).password_reset.deliver_later
    end
  end
end
