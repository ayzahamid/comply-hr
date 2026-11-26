class CreateEmployees < ActiveRecord::Migration[8.0]
  def change
    create_table :employees do |t|
      t.references :organization, null: false, foreign_key: true, index: false
      t.bigint :job_title_id, null: false
      t.bigint :department_id
      t.string :employee_code, null: false
      t.string :first_name, null: false
      t.string :last_name, null: false
      t.string :work_email
      t.string :country_code, null: false
      t.string :employment_type, null: false
      t.string :employment_status, null: false, default: "active"
      t.date :hire_date
      t.decimal :annual_gross_base_salary, precision: 14, scale: 2, null: false
      t.timestamps
      t.index [ :organization_id, :employee_code ], unique: true
      t.index [ :organization_id, :first_name, :last_name, :id ], name: "index_employees_on_tenant_and_name_order"
      t.index [ :organization_id, :country_code, :job_title_id ], name: "index_employees_on_tenant_country_and_job_title"
      t.index [ :organization_id, :job_title_id ]
      t.index [ :organization_id, :department_id ]
      t.foreign_key :job_titles, column: [ :organization_id, :job_title_id ], primary_key: [ :organization_id, :id ]
      # A null department skips the composite key, so the employee keeps its tenant without a department.
      t.foreign_key :departments, column: [ :organization_id, :department_id ], primary_key: [ :organization_id, :id ]
    end
  end
end
