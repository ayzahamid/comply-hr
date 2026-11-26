class Authentication::LogoutService < ApplicationService
  def call(session_id:)
    session = Session.find_by(id: session_id) if session_id
    session&.with_lock do
      session.update!(revoked_at: Time.current) unless session.revoked_at?
    end
  end
end
