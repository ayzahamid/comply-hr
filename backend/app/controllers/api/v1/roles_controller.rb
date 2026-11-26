class Api::V1::RolesController < Api::V1::AuthorizedController
  after_action :verify_policy_scoped, only: %i[ index show update destroy ]

  def index
    authorize Role
    scope = policy_scope(Role)
    page, per_page = pagination
    total = scope.count
    roles = scope.order(:name, :id).limit(per_page).offset((page - 1) * per_page).includes(:permissions)
    render json: {
      data: roles.map { |role| RoleSerializer.call(role) },
      meta: { page: page, per_page: per_page, total_count: total, total_pages: (total + per_page - 1) / per_page }
    }
  end

  def show
    role = authorize policy_scope(Role).find(params[:id])
    render json: { data: RoleSerializer.call(role) }
  end

  def create
    authorize Role
    fields = json_fields!("name", "permission_keys")
    invalid_parameters! unless fields["name"].is_a?(String)

    role = Roles::SaveService.call(actor: Current.user, name: fields["name"], permission_keys: permission_keys!(fields))
    render json: { data: RoleSerializer.call(role) }, status: :created
  end

  def update
    role = authorize policy_scope(Role).find(params[:id])
    fields = json_fields!("permission_keys")
    updated = Roles::SaveService.call(actor: Current.user, role_id: role.id, permission_keys: permission_keys!(fields))
    render json: { data: RoleSerializer.call(updated) }
  end

  def destroy
    role = authorize policy_scope(Role).find(params[:id])
    Roles::DeleteService.call(actor: Current.user, role_id: role.id)
    head :no_content
  end

  private

  def pagination
    page = Integer(params.fetch(:page, "1").to_s, 10, exception: false)
    per_page = Integer(params.fetch(:per_page, "25").to_s, 10, exception: false)
    invalid_parameters! unless page&.between?(1, 2_147_483_647) && per_page&.between?(1, 100)

    [ page, per_page ]
  end

  def permission_keys!(fields)
    keys = fields["permission_keys"]
    invalid_parameters! unless keys.is_a?(Array) && keys.all?(String)

    keys
  end
end
