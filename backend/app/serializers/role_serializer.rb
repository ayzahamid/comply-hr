class RoleSerializer
  def self.call(role)
    {
      id: role.id,
      name: role.name,
      built_in: role.system_key?,
      protected: role.protected_admin?,
      permission_keys: Authorization::OrganizationGrants.role_keys(role).sort
    }
  end
end
