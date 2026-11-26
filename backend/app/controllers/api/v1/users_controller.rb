class Api::V1::UsersController < Api::V1::AuthorizedController
  around_action :protect_search_logs, only: :index, if: -> { params[:q].present? }
  before_action :set_user, only: %i[ show update ]
  after_action :verify_policy_scoped

  def index
    authorize User
    @users = Users::ListService.call(scope: policy_scope(User), organization_id: pundit_user.organization_id,
      filters: query_params(:q, :status, :role_id, :sort, :direction, :page, :per_page))
  end

  def show
    authorize @user
  end

  def update
    authorize @user
    status = body_params.permit(:status)[:status]
    @user = Users::ChangeStatusService.call(actor: current_user, user_id: @user.id, status: status)
    render :show
  end

  private

  def set_user
    # Looking up within the tenant's scope makes a foreign-tenant ID the same 404 as a missing record.
    @user = policy_scope(User).find(params[:id])
  end
end
