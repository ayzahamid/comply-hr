class CreateSessions < ActiveRecord::Migration[8.0]
  def change
    create_table :sessions do |t|
      t.references :user, null: false, foreign_key: true
      t.inet :ip_address
      t.string :user_agent
      t.datetime :expires_at, null: false
      t.datetime :revoked_at
      t.timestamps
      t.index :expires_at
    end
  end
end
