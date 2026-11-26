class UserAccessSerializer
  def self.call(user)
    role = user.role
    overrides = user.permission_overrides.each_with_object({}) do |override, result|
      next unless Authorization::OrganizationGrants.organization_permission?(override.permission)

      result[override.permission.key] = override.effect
    end
    {
      user_id: user.id,
      role: role && { id: role.id, name: role.name, protected: role.protected_admin? },
      inherited_permissions: Authorization::OrganizationGrants.new(user).inherited_keys.sort,
      overrides: overrides,
      permissions: Authorization::ResolvePermissionsService.call(user: user).sort
    }
  end
end
