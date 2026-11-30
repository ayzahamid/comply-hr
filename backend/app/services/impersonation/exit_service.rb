class Impersonation::ExitService < ApplicationService
  # Rotates back to a fresh plain session for the actor with the original absolute expiry.
  def call(session:, ip_address: nil, user_agent: nil)
    Session.transaction do
      unless Impersonation::EndService.call(session: session, reason: "exit", revoke: true)
        raise Authorization::ChangeError.new("impersonation_unavailable", "Your session changed. Refresh and try again.")
      end

      session.user.sessions.create!(expires_at: session.expires_at, ip_address: ip_address, user_agent: user_agent)
    end
  end
end
