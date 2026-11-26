class Authorization::OrganizationGrants
  def initialize(user)
    @user = user
    @role = user.role if user.account_organization? && user.role&.organization_id == user.organization_id
  end

  def inherited_keys
    return Set.new unless @role

    grants = self.class.role_keys(@role)
    Authorization::Catalog.effective_keys(grants)
  end

  def keys
    return inherited_keys unless @role && !@role.protected_admin?

    grants = self.class.role_keys(@role)
    @user.permission_overrides.each do |override|
      permission = override.permission
      next unless override.organization_id == @user.organization_id && self.class.organization_permission?(permission)
      next if Authorization::Catalog::ADMIN_ONLY.include?(permission.key)

      grants.delete(permission.key) if override.deny?
      grants.add(permission.key) if override.allow?
    end
    Authorization::Catalog.effective_keys(grants)
  end

  def self.role_keys(role)
    grants = role.permissions.filter_map { |permission| permission.key if organization_permission?(permission) }.to_set
    role.protected_admin? ? grants : grants.subtract(Authorization::Catalog::ADMIN_ONLY)
  end

  def self.organization_permission?(permission)
    permission.scope == "organization" && Authorization::Catalog::ORGANIZATION_KEYS.include?(permission.key)
  end
end
