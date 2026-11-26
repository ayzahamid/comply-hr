class Api::V1::RolesController < Api::V1::AuthorizedController
  before_action :set_role, only: %i[ show update destroy ]
  after_action :verify_policy_scoped, only: %i[ index show update destroy ]

  def index
    authorize Role
    @roles = Roles::ListService.call(scope: policy_scope(Role), filters: query_params(:page, :per_page))
  end

  def show
    authorize @role
  end

  def create
    authorize Role
    role = body_params.permit(:name, permission_keys: [])
    @role = Roles::SaveService.call(actor: current_user, name: role[:name], permission_keys: role[:permission_keys])
    render :show, status: :created
  end

  def update
    authorize @role
    permission_keys = body_params.permit(permission_keys: [])[:permission_keys]
    @role = Roles::SaveService.call(actor: current_user, role_id: @role.id, permission_keys: permission_keys)
    render :show
  end

  def destroy
    authorize @role
    Roles::DeleteService.call(actor: current_user, role_id: @role.id)
    head :no_content
  end

  private

  def set_role
    # Looking up within the tenant's scope makes a foreign-tenant ID the same 404 as a missing record.
    @role = policy_scope(Role).find(params[:id])
  end
end
