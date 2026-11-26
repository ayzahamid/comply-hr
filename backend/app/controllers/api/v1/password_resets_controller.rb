class Api::V1::PasswordResetsController < Api::V1::BaseController
  include SessionAuthentication

  rate_limit to: 12, within: 15.minutes, name: "ip", only: :create, with: -> { render_rate_limit(15.minutes) }
  rate_limit to: 4, within: 15.minutes, name: "account", only: :create, by: -> { account_rate_key },
    with: -> { render_rate_limit(15.minutes) }
  rate_limit to: 20, within: 15.minutes, only: :update, with: -> { render_rate_limit(15.minutes) }

  def create
    Authentication::RequestPasswordResetService.call(email_address: body_params.permit(:email_address)[:email_address])
    render "api/v1/shared/submitted", status: :accepted
  end

  def update
    reset = body_params.permit(:token, :password, :password_confirmation)
    user = Authentication::ResetPasswordService.call(token: reset[:token], password: reset[:password],
      password_confirmation: reset[:password_confirmation])
    return render_error(:unprocessable_content, "token_invalid", "This reset link is invalid or has expired.") unless user

    clear_session
    head :no_content
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(User)

    render_validation_errors(error.record, fields: %w[password password_confirmation], message: "Check the submitted password.")
  end
end
