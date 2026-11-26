class CreateInvitations < ActiveRecord::Migration[8.0]
  def change
    create_table :invitations do |t|
      t.references :organization, null: false, foreign_key: true, index: false
      t.bigint :role_id, null: false
      t.bigint :invited_by_id, null: false
      t.bigint :accepted_user_id
      t.string :email_address, null: false
      t.string :status, null: false, default: "pending"
      t.integer :issue_version, null: false, default: 1
      t.datetime :expires_at, null: false
      t.datetime :accepted_at
      t.datetime :revoked_at
      t.timestamps
      t.index [ :organization_id, :email_address ], unique: true, where: "status = 'pending'",
        name: "index_invitations_on_outstanding_email"
      t.index [ :organization_id, :status, :created_at, :id ]
      t.index [ :organization_id, :role_id ]
      # Deleting an unassigned custom role removes its closed invitations. Outstanding ones block the delete.
      t.foreign_key :roles, column: [ :organization_id, :role_id ], primary_key: [ :organization_id, :id ],
        on_delete: :cascade
      t.foreign_key :users, column: [ :organization_id, :invited_by_id ], primary_key: [ :organization_id, :id ]
      t.foreign_key :users, column: [ :organization_id, :accepted_user_id ], primary_key: [ :organization_id, :id ]
    end
  end
end
