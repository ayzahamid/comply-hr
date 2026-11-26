class Authentication::LoginService < ApplicationService
  def call(email_address:, password:, previous_session_id: nil, ip_address: nil, user_agent: nil)
    return if password.blank? || password.bytesize > ActiveModel::SecurePassword::MAX_PASSWORD_LENGTH_ALLOWED ||
      password.include?("\0")

    user = User.authenticate_by(email_address: email_address, password: password)
    return unless Authentication::EligibleUserService.call(user: user)

    Session.transaction do
      Authentication::LogoutService.call(session_id: previous_session_id)
      user.sessions.create!(expires_at: 12.hours.from_now, ip_address: ip_address, user_agent: user_agent)
    end
  end
end
