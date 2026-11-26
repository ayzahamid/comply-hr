class Authorization::ResolvePermissionsService < ApplicationService
  def call(user:)
    return Set.new unless user&.account_organization? && Authentication::EligibleUserService.call(user: user)

    Authorization::OrganizationGrants.new(user).keys
  end
end
