class Authentication::EligibleUserService < ApplicationService
  def call(user:, session_started_at: nil)
    return false unless user&.active? && user.verified_at?
    return user.organization_id.nil? if user.account_platform?
    return false unless user.account_organization?

    organization = user.organization
    return false unless organization&.status == "active"

    session_started_at.nil? || organization.status_changed_at.nil? ||
      session_started_at >= organization.status_changed_at
  end
end
