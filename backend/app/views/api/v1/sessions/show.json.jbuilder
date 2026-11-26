organization = @user.organization
# Only a role from the account's own organization counts, as in permission resolution.
role = @user.role if @user.account_organization? && @user.role&.organization_id == @user.organization_id
grants = Authorization::ResolvePermissionsService.call(user: @user).sort

json.data do
  json.extract! @user, :id, :first_name, :last_name, :email_address, :account_scope
  if organization
    json.organization do
      json.extract! organization, :id, :name, :reporting_currency
    end
  else
    json.organization nil
  end
  if role
    json.role do
      json.partial! "api/v1/roles/summary", role: role
    end
  else
    json.role nil
  end
  json.permissions @user.account_organization? ? grants : []
  json.platform_permissions @user.account_platform? ? grants : []
end
