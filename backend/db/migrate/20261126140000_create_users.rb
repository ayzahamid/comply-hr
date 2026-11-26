class CreateUsers < ActiveRecord::Migration[8.0]
  def change
    create_table :users do |t|
      t.references :organization, foreign_key: true
      t.string :first_name, null: false
      t.string :last_name, null: false
      t.string :email_address, null: false
      t.string :password_digest, null: false
      t.string :status, null: false, default: "pending_verification"
      t.string :account_scope, null: false, default: "organization"
      t.datetime :verified_at
      t.timestamps
      t.index :email_address, unique: true
    end
  end
end
