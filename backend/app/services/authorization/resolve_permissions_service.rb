class Authorization::ResolvePermissionsService < ApplicationService
  def call(user:)
    return Set.new unless Authentication::EligibleUserService.call(user: user)

    if user.account_platform?
      return Authorization::Catalog.effective_keys(Authorization::Catalog::PLATFORM_KEYS.to_set)
    end

    Authorization::OrganizationGrants.new(user).keys
  end
end
