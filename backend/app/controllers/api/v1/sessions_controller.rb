class Api::V1::SessionsController < ApplicationController
  include SessionAuthentication

  wrap_parameters false
  before_action :prevent_caching, prepend: true

  rate_limit to: 30, within: 3.minutes, name: "ip", only: :create, with: -> { render_rate_limit }
  rate_limit to: 10, within: 3.minutes, name: "account", by: -> { account_rate_key },
    only: :create, with: -> { render_rate_limit }

  rescue_from ActionController::InvalidAuthenticityToken do
    render_error(:forbidden, "csrf_invalid", "Refresh the page and try again.")
  end

  rescue_from ActionDispatch::Http::Parameters::ParseError do
    render_error(:bad_request, "invalid_request", "The request is not valid JSON.")
  end

  def csrf
    render json: { data: { csrf_token: form_authenticity_token } }
  end

  def create
    credentials = params.permit(:email_address, :password)
    email, password = credentials.values_at(:email_address, :password)
    unless email.is_a?(String) && email.present? && email.bytesize <= 254 && password.is_a?(String) && password.present?
      return render_error(:unprocessable_content, "validation_failed", "Enter an email address and password.")
    end

    new_session = Authentication::LoginService.call(email_address: email, password: password,
      previous_session_id: signed_session_id, ip_address: request.remote_ip,
      user_agent: request.user_agent&.slice(0, 512))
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

  private

  def prevent_caching
    response.headers["Cache-Control"] = "no-store"
  end

  def account_rate_key
    Digest::SHA256.hexdigest(User.normalize_value_for(:email_address, params[:email_address].to_s))
  end

  def render_rate_limit
    response.headers["Retry-After"] = 3.minutes.to_i.to_s
    render_error(:too_many_requests, "rate_limited", "Too many sign-in attempts. Try again in a few minutes.")
  end

  def render_error(status, code, message)
    prevent_caching
    render json: { error: { code: code, message: message, request_id: request.request_id } }, status: status
  end
end
