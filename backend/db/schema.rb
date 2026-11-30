# This file is auto-generated from the current state of the database. Instead
# of editing this file, please use the migrations feature of Active Record to
# incrementally modify your database, and then regenerate this schema definition.
#
# This file is the source Rails uses to define your schema when running `bin/rails
# db:schema:load`. When creating a new database, `bin/rails db:schema:load` tends to
# be faster and is potentially less error prone than running all of your
# migrations from scratch. Old migrations may fail to apply correctly if those
# migrations use external dependencies or application code.
#
# It's strongly recommended that you check this file into your version control system.

ActiveRecord::Schema[8.0].define(version: 2026_11_30_090100) do
  # These are extensions that must be enabled in order to support this database
  enable_extension "pg_catalog.plpgsql"

  create_table "audit_logs", force: :cascade do |t|
    t.bigint "organization_id"
    t.bigint "actor_id"
    t.bigint "effective_user_id"
    t.string "action", null: false
    t.string "resource_type", null: false
    t.bigint "resource_id", null: false
    t.datetime "occurred_at", null: false
    t.string "request_id"
    t.jsonb "metadata", default: {}, null: false
    t.index ["actor_id"], name: "index_audit_logs_on_actor_id"
    t.index ["effective_user_id"], name: "index_audit_logs_on_effective_user_id"
    t.index ["occurred_at", "id"], name: "index_audit_logs_on_occurred_at_and_id"
    t.index ["organization_id", "occurred_at", "id"], name: "index_audit_logs_on_organization_id_and_occurred_at_and_id"
  end

  create_table "departments", force: :cascade do |t|
    t.bigint "organization_id", null: false
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index "organization_id, lower((name)::text)", name: "index_departments_on_organization_and_lower_name", unique: true
    t.index ["organization_id", "id"], name: "index_departments_on_organization_id_and_id", unique: true
  end

  create_table "employees", force: :cascade do |t|
    t.bigint "organization_id", null: false
    t.bigint "job_title_id", null: false
    t.bigint "department_id"
    t.string "employee_code", null: false
    t.string "first_name", null: false
    t.string "last_name", null: false
    t.string "work_email"
    t.string "country_code", null: false
    t.string "employment_type", null: false
    t.string "employment_status", default: "active", null: false
    t.date "hire_date"
    t.decimal "annual_gross_base_salary", precision: 14, scale: 2, null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["organization_id", "country_code", "job_title_id"], name: "index_employees_on_tenant_country_and_job_title"
    t.index ["organization_id", "department_id"], name: "index_employees_on_organization_id_and_department_id"
    t.index ["organization_id", "employee_code"], name: "index_employees_on_organization_id_and_employee_code", unique: true
    t.index ["organization_id", "first_name", "last_name", "id"], name: "index_employees_on_tenant_and_name_order"
    t.index ["organization_id", "job_title_id"], name: "index_employees_on_organization_id_and_job_title_id"
  end

  create_table "invitations", force: :cascade do |t|
    t.bigint "organization_id", null: false
    t.bigint "role_id", null: false
    t.bigint "invited_by_id", null: false
    t.bigint "accepted_user_id"
    t.string "email_address", null: false
    t.string "status", default: "pending", null: false
    t.integer "issue_version", default: 1, null: false
    t.datetime "expires_at", null: false
    t.datetime "accepted_at"
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["organization_id", "email_address"], name: "index_invitations_on_outstanding_email", unique: true, where: "((status)::text = 'pending'::text)"
    t.index ["organization_id", "role_id"], name: "index_invitations_on_organization_id_and_role_id"
    t.index ["organization_id", "status", "created_at", "id"], name: "idx_on_organization_id_status_created_at_id_381da84299"
  end

  create_table "job_titles", force: :cascade do |t|
    t.bigint "organization_id", null: false
    t.string "name", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index "organization_id, lower((name)::text)", name: "index_job_titles_on_organization_and_lower_name", unique: true
    t.index ["organization_id", "id"], name: "index_job_titles_on_organization_id_and_id", unique: true
  end

  create_table "organizations", force: :cascade do |t|
    t.string "name", null: false
    t.string "slug", null: false
    t.string "industry", null: false
    t.string "country_code", null: false
    t.string "reporting_currency", default: "USD", null: false
    t.string "status", default: "pending", null: false
    t.datetime "status_changed_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "initial_admin_id"
    t.datetime "reporting_currency_locked_at"
    t.index ["slug"], name: "index_organizations_on_slug", unique: true
    t.index ["status", "created_at"], name: "index_organizations_on_status_and_created_at"
  end

  create_table "permissions", force: :cascade do |t|
    t.string "key", null: false
    t.string "scope", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["key"], name: "index_permissions_on_key", unique: true
  end

  create_table "role_permissions", force: :cascade do |t|
    t.bigint "role_id", null: false
    t.bigint "permission_id", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["permission_id"], name: "index_role_permissions_on_permission_id"
    t.index ["role_id", "permission_id"], name: "index_role_permissions_on_role_id_and_permission_id", unique: true
  end

  create_table "roles", force: :cascade do |t|
    t.bigint "organization_id", null: false
    t.string "name", null: false
    t.string "system_key"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index "organization_id, lower((name)::text)", name: "index_roles_on_organization_and_lower_name", unique: true
    t.index ["organization_id", "id"], name: "index_roles_on_organization_id_and_id", unique: true
    t.index ["organization_id", "system_key"], name: "index_roles_on_organization_id_and_system_key", unique: true
  end

  create_table "sessions", force: :cascade do |t|
    t.bigint "user_id", null: false
    t.inet "ip_address"
    t.string "user_agent"
    t.datetime "expires_at", null: false
    t.datetime "revoked_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "impersonated_user_id"
    t.datetime "impersonation_started_at"
    t.datetime "impersonation_expires_at"
    t.string "impersonation_reason"
    t.index ["expires_at"], name: "index_sessions_on_expires_at"
    t.index ["impersonated_user_id"], name: "index_sessions_on_impersonated_user_id"
    t.index ["user_id"], name: "index_sessions_on_user_id"
  end

  create_table "user_permission_overrides", force: :cascade do |t|
    t.bigint "organization_id", null: false
    t.bigint "user_id", null: false
    t.bigint "permission_id", null: false
    t.string "effect", null: false
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.index ["permission_id"], name: "index_user_permission_overrides_on_permission_id"
    t.index ["user_id", "permission_id"], name: "index_user_permission_overrides_on_user_id_and_permission_id", unique: true
  end

  create_table "users", force: :cascade do |t|
    t.bigint "organization_id"
    t.string "first_name", null: false
    t.string "last_name", null: false
    t.string "email_address", null: false
    t.string "password_digest", null: false
    t.string "status", default: "pending_verification", null: false
    t.string "account_scope", default: "organization", null: false
    t.datetime "verified_at"
    t.datetime "created_at", null: false
    t.datetime "updated_at", null: false
    t.bigint "role_id"
    t.index ["email_address"], name: "index_users_on_email_address", unique: true
    t.index ["organization_id", "id"], name: "index_users_on_organization_id_and_id", unique: true
    t.index ["organization_id", "role_id"], name: "index_users_on_organization_id_and_role_id"
    t.index ["organization_id"], name: "index_users_on_organization_id"
    t.index ["role_id"], name: "index_users_on_role_id"
    t.check_constraint "role_id IS NULL OR organization_id IS NOT NULL AND account_scope::text = 'organization'::text", name: "users_role_requires_tenant"
  end

  add_foreign_key "audit_logs", "organizations"
  add_foreign_key "audit_logs", "users", column: "actor_id", on_delete: :nullify
  add_foreign_key "audit_logs", "users", column: "effective_user_id", on_delete: :nullify
  add_foreign_key "departments", "organizations"
  add_foreign_key "employees", "departments", column: ["organization_id", "department_id"], primary_key: ["organization_id", "id"]
  add_foreign_key "employees", "job_titles", column: ["organization_id", "job_title_id"], primary_key: ["organization_id", "id"]
  add_foreign_key "employees", "organizations"
  add_foreign_key "invitations", "organizations"
  add_foreign_key "invitations", "roles", column: ["organization_id", "role_id"], primary_key: ["organization_id", "id"], on_delete: :cascade
  add_foreign_key "invitations", "users", column: ["organization_id", "accepted_user_id"], primary_key: ["organization_id", "id"]
  add_foreign_key "invitations", "users", column: ["organization_id", "invited_by_id"], primary_key: ["organization_id", "id"]
  add_foreign_key "job_titles", "organizations"
  add_foreign_key "organizations", "users", column: ["id", "initial_admin_id"], primary_key: ["organization_id", "id"]
  add_foreign_key "role_permissions", "permissions"
  add_foreign_key "role_permissions", "roles"
  add_foreign_key "roles", "organizations"
  add_foreign_key "sessions", "users"
  add_foreign_key "sessions", "users", column: "impersonated_user_id", on_delete: :cascade
  add_foreign_key "user_permission_overrides", "permissions"
  add_foreign_key "user_permission_overrides", "users", column: ["organization_id", "user_id"], primary_key: ["organization_id", "id"]
  add_foreign_key "users", "organizations"
  add_foreign_key "users", "roles", column: ["organization_id", "role_id"], primary_key: ["organization_id", "id"]
end
