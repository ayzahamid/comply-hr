class CreateUserPermissionOverrides < ActiveRecord::Migration[8.0]
  def change
    create_table :user_permission_overrides do |t|
      t.bigint :organization_id, null: false
      t.bigint :user_id, null: false
      t.references :permission, null: false, foreign_key: true
      t.string :effect, null: false
      t.timestamps
      t.index [ :user_id, :permission_id ], unique: true
      t.foreign_key :users, column: [ :organization_id, :user_id ], primary_key: [ :organization_id, :id ]
    end
  end
end
