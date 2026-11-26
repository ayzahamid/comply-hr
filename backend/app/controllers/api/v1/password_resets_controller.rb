class Api::V1::PasswordResetsController < Api::V1::BaseController
  include SessionAuthentication

  rate_limit to: 12, within: 15.minutes, name: "ip", only: :create, with: -> { render_rate_limit(15.minutes) }
  rate_limit to: 4, within: 15.minutes, name: "account", only: :create, by: -> { account_rate_key },
    with: -> { render_rate_limit(15.minutes) }
  rate_limit to: 20, within: 15.minutes, only: :update, with: -> { render_rate_limit(15.minutes) }

  def create
    email = json_fields!("email_address")["email_address"]
    Authentication::RequestPasswordResetService.call(email_address: email) if email.is_a?(String) && email.bytesize <= 254
    render json: { data: { status: "submitted" } }, status: :accepted
  end

  def update
    fields = json_fields!("token", "password", "password_confirmation")
    token, password, confirmation = fields.values_at("token", "password", "password_confirmation")
    invalid_parameters! unless password.is_a?(String) && password.present? && confirmation.is_a?(String) && confirmation.present?

    if token.is_a?(String) && token.bytesize.between?(1, 4096)
      user = Authentication::ResetPasswordService.call(token: token, password: password, password_confirmation: confirmation)
    end
    return render_error(:unprocessable_content, "token_invalid", "This reset link is invalid or has expired.") unless user

    clear_session
    head :no_content
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(User)

    fields = error.record.errors.to_hash.stringify_keys.slice("password", "password_confirmation")
    render_error(:unprocessable_content, "validation_failed", "Check the submitted password.", fields: fields)
  end
end
