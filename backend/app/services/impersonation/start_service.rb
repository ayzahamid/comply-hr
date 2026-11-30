class Impersonation::StartService < ApplicationService
  WINDOW = 15.minutes
  REASONS = {
    "support_request" => "Support request",
    "issue_investigation" => "Issue investigation",
    "demonstration" => "Demonstration"
  }.freeze

  # Rotates the actor's session into a new one that carries the target. The original absolute expiry is kept.
  def call(session:, target_id:, reason_code:, password:, ip_address: nil, user_agent: nil)
    reject_input! unless REASONS.key?(reason_code) && password.is_a?(String) && password.present?
    actor = session.user
    unless password_matches?(actor, password)
      raise Authorization::ChangeError.new("reauthentication_failed", "The password is incorrect.")
    end

    candidate = User.account_organization.find(target_id)
    Session.transaction do
      organization = Organization.lock.find(candidate.organization_id)
      target = organization.users.lock.find(candidate.id)
      target.organization = organization
      unless Authentication::EligibleUserService.call(user: target)
        raise Authorization::ChangeError.new("impersonation_target_ineligible",
          "Only active, verified members of an active organization can be viewed.")
      end

      current = Session.lock.find(session.id)
      if current.revoked_at? || current.impersonating?
        raise Authorization::ChangeError.new("impersonation_unavailable", "Your session changed. Refresh and try again.")
      end

      started_at = Time.current
      current.update!(revoked_at: started_at)
      rotated = actor.sessions.create!(expires_at: current.expires_at, ip_address: ip_address, user_agent: user_agent,
        impersonated_user: target, impersonation_started_at: started_at, impersonation_reason: reason_code,
        impersonation_expires_at: [ started_at + WINDOW, current.expires_at ].min)
      Audit::RecordService.call(action: "platform.impersonation_started", resource: target, organization: organization,
        actor: actor, effective_user: target, metadata: { reason_code: reason_code })
      rotated
    end
  end

  private

  def password_matches?(actor, password)
    password.bytesize <= ActiveModel::SecurePassword::MAX_PASSWORD_LENGTH_ALLOWED && !password.include?("\0") &&
      actor.authenticate(password).present?
  end
end
