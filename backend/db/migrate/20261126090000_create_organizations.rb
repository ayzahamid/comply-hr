class CreateOrganizations < ActiveRecord::Migration[8.0]
  def change
    create_table :organizations do |t|
      t.string :name, null: false
      t.string :slug, null: false
      t.string :industry, null: false
      t.string :country_code, null: false
      t.string :reporting_currency, default: "USD", null: false
      t.string :status, default: "pending", null: false
      t.datetime :status_changed_at
      t.timestamps

      t.index :slug, unique: true
      t.index [ :status, :created_at ]
    end
  end
end
