class Api::V1::UserAccessController < Api::V1::AuthorizedController
  after_action :verify_policy_scoped

  def update_role
    user = authorize policy_scope(User).find(params[:id])
    fields = json_fields!("role_id", "confirm_administrator_change")
    role_id = fields["role_id"]
    confirmation = fields.fetch("confirm_administrator_change", false)
    invalid_parameters! unless role_id.is_a?(Integer) && role_id.positive? && [ true, false ].include?(confirmation)

    user = Roles::AssignService.call(actor: Current.user, user_id: user.id, role_id: role_id,
      confirm_administrator_change: confirmation)
    render json: { data: UserAccessSerializer.call(user) }
  end

  def show_permissions
    user = authorize policy_scope(User).find(params[:id])
    render json: { data: UserAccessSerializer.call(user) }
  end

  def update_permissions
    user = authorize policy_scope(User).find(params[:id])
    overrides = json_fields!("overrides")["overrides"]
    invalid_parameters! unless overrides.is_a?(Hash) && overrides.present?

    user = UserPermissions::UpdateService.call(actor: Current.user, user_id: user.id, overrides: overrides)
    render json: { data: UserAccessSerializer.call(user) }
  end
end
