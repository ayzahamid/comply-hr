role = @user.role
overrides = @user.permission_overrides
  .select { |override| Authorization::OrganizationGrants.organization_permission?(override.permission) }
  .to_h { |override| [ override.permission.key, override.effect ] }

json.data do
  json.user_id @user.id
  if role
    json.role do
      json.extract! role, :id, :name
      json.protected role.protected_admin?
    end
  else
    json.role nil
  end
  json.inherited_permissions Authorization::OrganizationGrants.new(@user).inherited_keys.sort
  json.overrides overrides
  json.permissions Authorization::ResolvePermissionsService.call(user: @user).sort
end
