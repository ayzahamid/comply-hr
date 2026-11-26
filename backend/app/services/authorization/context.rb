class Authorization::Context
  def initialize(user)
    @user = user
  end

  def organization_id
    return unless @user&.account_organization? && Authentication::EligibleUserService.call(user: @user)

    @user.organization_id
  end

  def permissions
    @permissions ||= Authorization::ResolvePermissionsService.call(user: @user).freeze
  end
end
