class Api::V1::SessionsController < Api::V1::BaseController
  include OnboardingAccess

  # Signing out also ends an impersonation, so it stays available in a read-only session.
  skip_before_action :reject_writes_while_impersonating, only: :destroy

  rate_limit to: 30, within: 3.minutes, name: "ip", only: :create, with: -> { render_rate_limit }
  rate_limit to: 10, within: 3.minutes, name: "account", by: -> { account_rate_key },
    only: :create, with: -> { render_rate_limit }

  rescue_from ActionController::ParameterMissing, with: :render_missing_credentials

  def csrf
    @csrf_token = form_authenticity_token
  end

  def create
    email_address, password = params.expect(:email_address, :password)
    return render_missing_credentials unless credentials_well_formed?(email_address, password)

    restricted_user = nil
    new_session = Authentication::LoginService.call(email_address: email_address, password: password,
      previous_session_id: signed_session_id, ip_address: request.remote_ip,
      user_agent: request.user_agent&.slice(0, 512)) { |user| restricted_user = user }

    onboarding_state = Authentication::OnboardingState.for(restricted_user)
    return deny_restricted_account(restricted_user, onboarding_state) if onboarding_state
    return render_error(:unauthorized, "invalid_credentials", "The email address or password is incorrect.") unless new_session

    establish_session(new_session)
    @session = Current.session
    render :show, status: :created
  end

  def show
    return render_error(:unauthorized, "unauthenticated", "Sign in to continue.") unless resume_session

    @session = Current.session
  end

  def destroy
    Authentication::LogoutService.call(session_id: signed_session_id)
    clear_session
    head :no_content
  end

  private

  def credentials_well_formed?(email_address, password)
    email_address.is_a?(String) && email_address.bytesize <= 254 && password.is_a?(String)
  end

  def render_missing_credentials
    render_error(:unprocessable_content, "validation_failed", "Enter an email address and password.")
  end

  # Correct credentials for an account still in onboarding earn a scoped proof instead of a session.
  def deny_restricted_account(user, onboarding_state)
    Authentication::LogoutService.call(session_id: signed_session_id)
    clear_session
    establish_onboarding_access(user)
    render_error(:forbidden, onboarding_state.fetch(:status), "Check your organization registration status.")
  end
end
