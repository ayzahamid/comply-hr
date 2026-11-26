class Api::V1::InvitationsController < Api::V1::AuthorizedController
  rate_limit to: 3, within: 15.minutes, only: :resend, by: -> { params[:id].to_s },
    with: -> { render_rate_limit(15.minutes) }
  before_action :set_invitation, only: %i[ resend destroy ]
  after_action :verify_policy_scoped, except: :create

  def index
    authorize Invitation
    @invitations = Invitations::ListService.call(scope: policy_scope(Invitation), filters: query_params(:page, :per_page))
  end

  def create
    authorize Invitation
    invitation = body_params.permit(:email_address, :role_id)
    @invitation = Invitations::CreateService.call(actor: current_user, email_address: invitation[:email_address],
      role_id: invitation[:role_id])
    render :show, status: :created
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Invitation)

    render_validation_errors(error.record, fields: %w[email_address])
  end

  def resend
    authorize @invitation
    @invitation = Invitations::ResendService.call(actor: current_user, invitation_id: @invitation.id)
    render :show
  end

  def destroy
    authorize @invitation
    Invitations::RevokeService.call(actor: current_user, invitation_id: @invitation.id)
    head :no_content
  end

  private

  def set_invitation
    # Looking up within the tenant's scope makes a foreign-tenant ID the same 404 as a missing record.
    @invitation = policy_scope(Invitation).find(params[:id])
  end
end
