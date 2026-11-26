module Authentication::OnboardingState
  def self.for(user)
    return unless user&.account_organization? && !user.inactive? && user.organization

    organization = user.organization
    status = if %w[rejected suspended].include?(organization.status)
      "organization_#{organization.status}"
    elsif user.awaiting_email_verification?
      "email_unverified"
    elsif user.active? && user.verified_at?
      "organization_#{organization.status}"
    end
    return unless status

    { status: status, organization: { name: organization.name }, can_resend_verification: status == "email_unverified" }
  end
end
