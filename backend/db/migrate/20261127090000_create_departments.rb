class CreateDepartments < ActiveRecord::Migration[8.0]
  def change
    create_table :departments do |t|
      t.references :organization, null: false, foreign_key: true, index: false
      t.string :name, null: false
      t.timestamps
      t.index [ :organization_id, :id ], unique: true
      t.index "organization_id, lower(name)", unique: true, name: "index_departments_on_organization_and_lower_name"
    end
  end
end
