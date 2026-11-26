class Api::V1::EmailVerificationsController < Api::V1::BaseController
  include OnboardingAccess

  before_action :require_onboarding_access, only: :resend
  rate_limit to: 20, within: 10.minutes, only: :create, with: -> { render_rate_limit(10.minutes) }
  rate_limit to: 3, within: 15.minutes, only: :resend, by: -> { onboarding_user.id },
    with: -> { render_rate_limit(15.minutes) }

  def create
    user = Authentication::VerifyEmailService.call(token: body_params.permit(:token)[:token])
    return render_error(:unprocessable_content, "token_invalid", "This verification link is invalid or has expired.") unless user

    reset_session
    establish_onboarding_access(user)
    @onboarding_state = Authentication::OnboardingState.for(user)
    render "api/v1/shared/onboarding_state"
  end

  def resend
    unless Authentication::ResendVerificationService.call(user: onboarding_user)
      return render_error(:forbidden, "verification_unavailable", "Verification is unavailable for this account.")
    end

    render "api/v1/shared/submitted", status: :accepted
  end

  private

  def require_onboarding_access
    return if onboarding_user

    render_error(:unauthorized, "unauthenticated", "Sign in to resend the verification email.")
  end
end
