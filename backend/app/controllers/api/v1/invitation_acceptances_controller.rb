class Api::V1::InvitationAcceptancesController < Api::V1::BaseController
  include SessionAuthentication

  FIELDS = %w[token first_name last_name password password_confirmation].freeze

  rate_limit to: 20, within: 10.minutes, with: -> { render_rate_limit(10.minutes) }

  def preview
    @invitation = Invitations::PreviewService.call(token: body_params.permit(:token)[:token])
    return render_invalid_token unless @invitation

    render :preview
  end

  def create
    acceptance = body_params.permit(*FIELDS)
    user = Invitations::AcceptService.call(token: acceptance[:token], first_name: acceptance[:first_name],
      last_name: acceptance[:last_name], password: acceptance[:password],
      password_confirmation: acceptance[:password_confirmation])
    return render_invalid_token unless user

    clear_session
    head :no_content
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(User)

    render_validation_errors(error.record, fields: FIELDS)
  end

  private

  def render_invalid_token
    render_error(:unprocessable_content, "token_invalid", "This invitation link is invalid or has expired.")
  end
end
