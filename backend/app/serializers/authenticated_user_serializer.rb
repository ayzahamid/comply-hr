class AuthenticatedUserSerializer
  def self.call(user)
    organization = user.organization
    role = user.role if user.account_organization? && user.role&.organization_id == user.organization_id
    {
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      email_address: user.email_address,
      account_scope: user.account_scope,
      organization: organization && { id: organization.id, name: organization.name },
      role: role && { id: role.id, name: role.name },
      permissions: Authorization::ResolvePermissionsService.call(user: user).sort
    }
  end
end
