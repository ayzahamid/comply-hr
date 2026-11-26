class Authentication::ResolveSessionService < ApplicationService
  def call(session_id:)
    session = Session.includes(user: :organization).find_by(id: session_id) if session_id
    return if session.nil? || session.revoked_at? || session.expires_at <= Time.current

    if Authentication::EligibleUserService.call(user: session.user, session_started_at: session.created_at)
      session
    else
      Authentication::LogoutService.call(session_id: session.id)
      nil
    end
  end
end
