class Authentication::RevokeSessionsService < ApplicationService
  def call(scope:, revoked_at: Time.current)
    scope.where(revoked_at: nil).find_each do |session|
      Impersonation::EndService.call(session: session, reason: "session_ended")
      session.update!(revoked_at: revoked_at)
    end
  end
end
