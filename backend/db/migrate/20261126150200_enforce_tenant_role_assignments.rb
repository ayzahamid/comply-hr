class EnforceTenantRoleAssignments < ActiveRecord::Migration[8.0]
  def change
    add_foreign_key :users, :roles, column: [ :organization_id, :role_id ],
      primary_key: [ :organization_id, :id ], validate: false
    # A composite foreign key skips rows with a NULL tenant. Role assignments must always reach that key.
    add_check_constraint :users, "role_id IS NULL OR (organization_id IS NOT NULL AND account_scope = 'organization')",
      name: "users_role_requires_tenant", validate: false
  end
end
