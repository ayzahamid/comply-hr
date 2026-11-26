class Api::V1::InvitationAcceptancesController < Api::V1::BaseController
  include SessionAuthentication

  FIELDS = %w[token first_name last_name password password_confirmation].freeze

  rate_limit to: 20, within: 10.minutes, with: -> { render_rate_limit(10.minutes) }

  def preview
    token = json_fields!("token")["token"]
    invitation = Invitation.includes(:organization, :role).find_by_token_for(:acceptance, token) if token?(token)
    return invalid_token unless invitation&.usable? && invitation.organization.status == "active"

    render json: { data: { organization: { name: invitation.organization.name }, email_address: invitation.email_address,
                           role: { name: invitation.role.name } } }
  end

  def create
    fields = json_fields!(*FIELDS)
    invalid_parameters! unless FIELDS.all? { |field| fields[field].is_a?(String) }

    if token?(fields["token"])
      user = Invitations::AcceptService.call(**fields.except("token").symbolize_keys, token: fields["token"])
    end
    return invalid_token unless user

    clear_session
    head :no_content
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(User)

    render_error(:unprocessable_content, "validation_failed", "Check the submitted values.",
      fields: error.record.errors.to_hash.stringify_keys.slice(*FIELDS))
  end

  private

  def token?(token)
    token.is_a?(String) && token.bytesize.between?(1, 4096)
  end

  def invalid_token
    render_error(:unprocessable_content, "token_invalid", "This invitation link is invalid or has expired.")
  end
end
