module SessionAuthentication
  extend ActiveSupport::Concern

  private

  def current_user
    Current.user
  end

  def signed_session_id
    cookies.signed[:session_id]
  end

  def resume_session
    Current.session ||= Authentication::ResolveSessionService.call(session_id: signed_session_id)
  end

  def establish_session(session)
    reset_session
    Current.session = session
    cookies.signed[:session_id] = {
      value: session.id, expires: session.expires_at, httponly: true,
      secure: Rails.env.production?, same_site: :lax, path: "/"
    }
  end

  def clear_session
    reset_session
    Current.session = nil
    cookies.delete(:session_id, path: "/")
  end
end
