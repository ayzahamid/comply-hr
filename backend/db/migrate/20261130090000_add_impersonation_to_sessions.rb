class AddImpersonationToSessions < ActiveRecord::Migration[8.0]
  disable_ddl_transaction!

  def change
    add_column :sessions, :impersonated_user_id, :bigint
    add_column :sessions, :impersonation_started_at, :datetime
    add_column :sessions, :impersonation_expires_at, :datetime
    add_column :sessions, :impersonation_reason, :string
    add_index :sessions, :impersonated_user_id, algorithm: :concurrently
    # Deleting a target ends any session that was viewing as it.
    add_foreign_key :sessions, :users, column: :impersonated_user_id, on_delete: :cascade, validate: false
  end
end
