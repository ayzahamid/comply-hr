class AddInitialAdminToOrganizations < ActiveRecord::Migration[8.0]
  def change
    add_column :organizations, :initial_admin_id, :bigint
    add_foreign_key :organizations, :users, column: [ :id, :initial_admin_id ],
      primary_key: [ :organization_id, :id ], validate: false
  end
end
