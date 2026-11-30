class Authentication::ResolveSessionService < ApplicationService
  def call(session_id:)
    session = Session.includes(user: :organization, impersonated_user: :organization).find_by(id: session_id) if session_id
    return if session.nil?

    if session.revoked_at? || session.expires_at <= Time.current
      Impersonation::EndService.call(session: session, reason: "session_ended")
      return
    end

    unless Authentication::EligibleUserService.call(user: session.user, session_started_at: session.created_at)
      Authentication::LogoutService.call(session_id: session.id, reason: "session_ended")
      return
    end

    end_lapsed_impersonation(session)
    session
  end

  private

  # A target-side end restores the actor on the same session, because the actor's own session is still eligible.
  def end_lapsed_impersonation(session)
    return unless session.impersonating?

    reason = if session.impersonation_expires_at <= Time.current
      "expired"
    elsif !Authentication::EligibleUserService.call(user: session.impersonated_user,
      session_started_at: session.impersonation_started_at)
      "target_ineligible"
    end
    Impersonation::EndService.call(session: session, reason: reason) if reason
  end
end
