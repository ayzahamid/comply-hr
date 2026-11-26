class CreateAuditLogs < ActiveRecord::Migration[8.0]
  def change
    create_table :audit_logs do |t|
      t.references :organization, foreign_key: true, index: false
      t.references :actor, foreign_key: { to_table: :users, on_delete: :nullify }
      t.references :effective_user, foreign_key: { to_table: :users, on_delete: :nullify }
      t.string :action, null: false
      t.string :resource_type, null: false
      t.bigint :resource_id, null: false
      t.datetime :occurred_at, null: false
      t.string :request_id
      t.jsonb :metadata, default: {}, null: false
      t.index [ :organization_id, :occurred_at, :id ]
      t.index [ :occurred_at, :id ]
    end
  end
end
