class CreateRoleCatalog < ActiveRecord::Migration[8.0]
  def change
    create_table :roles do |t|
      t.references :organization, null: false, foreign_key: true, index: false
      t.string :name, null: false
      t.string :system_key
      t.timestamps
      t.index [ :organization_id, :id ], unique: true
      t.index [ :organization_id, :system_key ], unique: true
      t.index "organization_id, lower(name)", unique: true, name: "index_roles_on_organization_and_lower_name"
    end

    create_table :permissions do |t|
      t.string :key, null: false
      t.string :scope, null: false
      t.timestamps
      t.index :key, unique: true
    end

    create_table :role_permissions do |t|
      t.references :role, null: false, foreign_key: true, index: false
      t.references :permission, null: false, foreign_key: true
      t.timestamps
      t.index [ :role_id, :permission_id ], unique: true
    end

    add_column :users, :role_id, :bigint
  end
end
