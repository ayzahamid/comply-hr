class IndexUserRoleAssignments < ActiveRecord::Migration[8.0]
  disable_ddl_transaction!

  def change
    add_index :users, [ :organization_id, :id ], unique: true, algorithm: :concurrently
    add_index :users, [ :organization_id, :role_id ], algorithm: :concurrently
    add_index :users, :role_id, algorithm: :concurrently
  end
end
