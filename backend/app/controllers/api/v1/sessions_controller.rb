class Api::V1::SessionsController < Api::V1::BaseController
  include SessionAuthentication
  include OnboardingAccess

  rate_limit to: 30, within: 3.minutes, name: "ip", only: :create, with: -> { render_rate_limit }
  rate_limit to: 10, within: 3.minutes, name: "account", by: -> { account_rate_key },
    only: :create, with: -> { render_rate_limit }

  def csrf
    render json: { data: { csrf_token: form_authenticity_token } }
  end

  def create
    credentials = params.permit(:email_address, :password)
    email, password = credentials.values_at(:email_address, :password)
    unless email.is_a?(String) && email.present? && email.bytesize <= 254 && password.is_a?(String) && password.present?
      return render_error(:unprocessable_content, "validation_failed", "Enter an email address and password.")
    end

    restricted_user = nil
    new_session = Authentication::LoginService.call(email_address: email, password: password,
      previous_session_id: signed_session_id, ip_address: request.remote_ip,
      user_agent: request.user_agent&.slice(0, 512)) { |user| restricted_user = user }
    if (state = Authentication::OnboardingState.for(restricted_user))
      Authentication::LogoutService.call(session_id: signed_session_id)
      clear_session
      establish_onboarding_access(restricted_user)
      return render_error(:forbidden, state.fetch(:status), "Check your organization registration status.")
    end
    unless new_session
      return render_error(:unauthorized, "invalid_credentials", "The email address or password is incorrect.")
    end

    establish_session(new_session)
    render json: { data: AuthenticatedUserSerializer.call(Current.user) }, status: :created
  end

  def show
    if resume_session
      render json: { data: AuthenticatedUserSerializer.call(Current.user) }
    else
      render_error(:unauthorized, "unauthenticated", "Sign in to continue.")
    end
  end

  def destroy
    Authentication::LogoutService.call(session_id: signed_session_id)
    clear_session
    head :no_content
  end
end
