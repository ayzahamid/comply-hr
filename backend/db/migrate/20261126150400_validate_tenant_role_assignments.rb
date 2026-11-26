class ValidateTenantRoleAssignments < ActiveRecord::Migration[8.0]
  def up
    validate_foreign_key :users, :roles, column: [ :organization_id, :role_id ]
    validate_check_constraint :users, name: "users_role_requires_tenant"
  end

  def down
    # The previous migration owns these constraints. Validation does not change which new writes are allowed.
  end
end
