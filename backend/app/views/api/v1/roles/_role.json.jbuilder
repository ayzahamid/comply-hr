json.extract! role, :id, :name
json.built_in role.system_key?
json.protected role.protected_admin?
json.permission_keys Authorization::OrganizationGrants.role_keys(role).sort
