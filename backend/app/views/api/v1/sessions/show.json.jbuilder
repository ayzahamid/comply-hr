# While impersonating, the identity is the target's and grants are the read-only, salary-free set.
user = @session.effective_user
organization = user.organization
# Only a role from the account's own organization counts, as in permission resolution.
role = user.role if user.account_organization? && user.role&.organization_id == user.organization_id
grants = Authorization::Context.for_session(@session).permissions.sort

json.data do
  json.extract! user, :id, :first_name, :last_name, :email_address, :account_scope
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
  json.permissions user.account_organization? ? grants : []
  json.platform_permissions user.account_platform? ? grants : []
  if @session.impersonating?
    json.impersonation do
      json.actor do
        json.extract! @session.user, :first_name, :last_name
      end
      json.started_at @session.impersonation_started_at
      json.expires_at @session.impersonation_expires_at
      json.reason_code @session.impersonation_reason
    end
  else
    json.impersonation nil
  end
end
