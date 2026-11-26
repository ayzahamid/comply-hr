class Api::V1::InvitationsController < Api::V1::AuthorizedController
  after_action :verify_policy_scoped, except: :create

  rate_limit to: 3, within: 15.minutes, only: :resend, by: -> { params[:id].to_s },
    with: -> { render_rate_limit(15.minutes) }

  def index
    authorize Invitation
    scope = policy_scope(Invitation).pending
    page, per_page = pagination
    total = scope.count
    invitations = scope.includes(:role, :invited_by).order(created_at: :desc, id: :desc)
      .offset((page - 1) * per_page).limit(per_page)
    render json: {
      data: invitations.map { |invitation| InvitationSerializer.call(invitation) },
      meta: { page: page, per_page: per_page, total_count: total, total_pages: (total + per_page - 1) / per_page }
    }
  end

  def create
    authorize Invitation
    email, role_id = json_fields!("email_address", "role_id").values_at("email_address", "role_id")
    invalid_parameters! unless email.is_a?(String) && email.bytesize <= 254 && role_id.is_a?(Integer) && role_id.positive?

    invitation = Invitations::CreateService.call(actor: Current.user, email_address: email, role_id: role_id)
    render json: { data: InvitationSerializer.call(invitation) }, status: :created
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Invitation)

    render_error(:unprocessable_content, "validation_failed", "Check the submitted values.",
      fields: error.record.errors.to_hash.stringify_keys.slice("email_address"))
  end

  def resend
    invitation = authorize policy_scope(Invitation).find(params[:id])
    invitation = Invitations::ResendService.call(actor: Current.user, invitation_id: invitation.id)
    render json: { data: InvitationSerializer.call(invitation) }
  end

  def destroy
    invitation = authorize policy_scope(Invitation).find(params[:id])
    Invitations::RevokeService.call(actor: Current.user, invitation_id: invitation.id)
    head :no_content
  end
end
