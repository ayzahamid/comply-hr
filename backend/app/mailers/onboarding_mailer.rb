class OnboardingMailer < ApplicationMailer
  def verification
    user = User.includes(:organization).find_by(id: params[:user_id])
    return unless user&.awaiting_email_verification? && %w[pending active].include?(user.organization&.status)

    notice(user, subject: "Verify your ComplyHR email",
      message: "Verify your work email to continue setting up #{user.organization.name}. The link expires in 24 hours.",
      action: "Verify email", path: "/verify-email", token: user.generate_token_for(:email_verification))
  end

  def review_requested
    user = User.includes(:organization).find_by(id: params[:user_id])
    reviewer = User.find_by(id: params[:reviewer_id])
    return unless user&.active? && user.verified_at? && user.organization&.status == "pending" &&
      user.organization.initial_admin_id == user.id && reviewer&.account_platform? &&
      Authentication::EligibleUserService.call(user: reviewer)

    notice(reviewer, subject: "Organization ready for review",
      message: "#{user.organization.name} has verified its administrator email and is awaiting review.",
      action: "Review organization", path: "/platform/organizations/#{user.organization_id}")
  end

  def lifecycle
    organization = Organization.includes(:initial_admin).find_by(id: params[:organization_id])
    return unless organization&.initial_admin && organization.status == params[:status] &&
      organization.status_changed_at&.iso8601(6) == params[:transition_at]

    subject, message, action = case params[:transition]
    when "approve"
      [
        "Your organization was approved",
        "#{organization.name} is active. You can sign in to your ComplyHR workspace.",
        "Sign in"
      ]
    when "reactivate"
      [
        "Your organization access is restored",
        "Workspace access for #{organization.name} is active again. Sign in to start a new session.",
        "Sign in"
      ]
    when "reject"
      [
        "Your organization registration was declined",
        "#{organization.name} was not approved. Sign in to view your registration status.",
        "Check registration status"
      ]
    when "suspend"
      [
        "Your organization access is suspended",
        "Workspace access for #{organization.name} is suspended. Contact your ComplyHR support contact for assistance.",
        "Check organization status"
      ]
    end
    return unless subject

    reason = Organizations::LifecycleTransition::REASONS.values.filter_map { |reasons| reasons[params[:reason_code]] }.first
    message = "#{message} Review reason: #{reason}." if reason
    notice(organization.initial_admin, subject: subject, message: message, action: action, path: "/login")
  end

  def password_reset
    user = User.find_by(id: params[:user_id])
    return unless user&.password_recovery_available? && user.updated_at.iso8601(6) == params[:account_version]

    notice(user, subject: "Reset your ComplyHR password",
      message: "Use this link to choose a new password. It expires in 15 minutes and can be used once.",
      action: "Reset password", path: "/reset-password", token: user.password_reset_token)
  end

  private

  def notice(recipient, subject:, message:, action:, path:, token: nil)
    @recipient = recipient.first_name
    @heading = subject
    @message = message
    @action = action
    @url = frontend_link(path, token: token)
    mail(to: recipient.email_address, subject: subject, template_name: "notice")
  end
end
