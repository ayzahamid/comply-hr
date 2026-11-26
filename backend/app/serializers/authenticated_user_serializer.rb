class AuthenticatedUserSerializer
  def self.call(user)
    organization = user.organization
    {
      id: user.id,
      first_name: user.first_name,
      last_name: user.last_name,
      email_address: user.email_address,
      account_scope: user.account_scope,
      organization: organization && { id: organization.id, name: organization.name }
    }
  end
end
