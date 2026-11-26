class Authentication::LoginService < ApplicationService
  def call(email_address:, password:, previous_session_id: nil, ip_address: nil, user_agent: nil)
    return if password.blank? || password.bytesize > ActiveModel::SecurePassword::MAX_PASSWORD_LENGTH_ALLOWED ||
      password.include?("\0")

    user = User.authenticate_by(email_address: email_address, password: password)
    return unless user

    Session.transaction do
      organization = Organization.lock.find_by(id: user.organization_id) if user.organization_id
      current_user = User.lock.find_by(id: user.id)
      next unless current_user && current_user.organization_id == user.organization_id &&
        current_user.password_digest == user.password_digest && current_user.email_address == user.email_address

      current_user.organization = organization if organization
      unless Authentication::EligibleUserService.call(user: current_user)
        yield current_user if block_given?
        next
      end

      Authentication::LogoutService.call(session_id: previous_session_id)
      current_user.sessions.create!(expires_at: 12.hours.from_now, ip_address: ip_address, user_agent: user_agent)
    end
  end
end
