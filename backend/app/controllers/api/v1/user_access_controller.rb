class Api::V1::UserAccessController < Api::V1::AuthorizedController
  before_action :set_user
  after_action :verify_policy_scoped

  def show_permissions
    authorize @user
    render :show
  end

  def update_role
    authorize @user
    assignment = body_params.permit(:role_id, :confirm_administrator_change)
    @user = Roles::AssignService.call(actor: current_user, user_id: @user.id, role_id: assignment[:role_id],
      confirm_administrator_change: assignment.fetch(:confirm_administrator_change, false))
    render :show
  end

  def update_permissions
    authorize @user
    overrides = body_params.permit(overrides: {}).to_h[:overrides]
    @user = UserPermissions::UpdateService.call(actor: current_user, user_id: @user.id, overrides: overrides)
    render :show
  end

  private

  def set_user
    # Looking up within the tenant's scope makes a foreign-tenant ID the same 404 as a missing record.
    @user = policy_scope(User).find(params[:id])
  end
end
