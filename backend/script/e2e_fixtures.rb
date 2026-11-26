db = ActiveRecord::Base.connection_db_config
unless Rails.env.test? && db.database == "comply_hr_e2e" && db.host == "127.0.0.1" &&
    ActiveRecord::Base.lease_connection.select_value("SELECT current_database()") == "comply_hr_e2e"
  abort "Refusing to modify records outside the isolated E2E database."
end

email = "amina@browser.example.test"
registration_email = "onboarding@browser.example.test"
recovery_email = "recovery@browser.example.test"
invitee_emails = %w[invitee revoked-invitee expired-invitee].map { |name| "#{name}@browser.example.test" }

case ARGV.fetch(0)
when "seed"
  User.transaction do
    if (registration = User.find_by(email_address: registration_email))
      tenant = registration.organization
      abort "Unexpected browser registration fixture" unless tenant&.initial_admin_id == registration.id
      AuditLog.for_organization(tenant).delete_all
      tenant.update!(initial_admin: nil)
      tenant.users.destroy_all
      tenant.roles.destroy_all
      tenant.destroy!
    end

    Invitation.where(organization_id: Organization.where("slug LIKE 'browser-%'").select(:id)).delete_all
    User.where(email_address: invitee_emails).destroy_all

    tenants = {
      "active" => [ "Harbor Works", "active" ],
      "foreign" => [ "Cedar Works", "active" ],
      "pending" => [ "Juniper Works", "pending" ],
      "suspended" => [ "Maple Works", "suspended" ]
    }
    organizations = tenants.to_h do |key, (name, status)|
      organization = Organization.find_or_initialize_by(slug: "browser-#{key}")
      organization.update!(name: name, industry: "Technology", country_code: "PK", status: status)
      Roles::ProvisionDefaultsService.call(organization: organization)
      [ key, organization ]
    end

    {
      email => [ "Amina", organizations.fetch("active"), "active", "hr_coordinator" ],
      "admin@browser.example.test" => [ "Mira", organizations.fetch("active"), "active", Role::ADMIN_KEY ],
      "foreign-admin@browser.example.test" => [ "Uma", organizations.fetch("foreign"), "active", Role::ADMIN_KEY ],
      "foreign-coordinator@browser.example.test" => [ "Cyrus", organizations.fetch("foreign"), "active", "hr_coordinator" ],
      "generalist@browser.example.test" => [ "Noor", organizations.fetch("active"), "active", "hr_generalist" ],
      recovery_email => [ "Keira", organizations.fetch("active"), "active", "hr_coordinator" ],
      "inactive@browser.example.test" => [ "Inactive", organizations.fetch("active"), "inactive" ],
      "pending@browser.example.test" => [ "Pending", organizations.fetch("pending"), "active" ],
      "suspended@browser.example.test" => [ "Suspended", organizations.fetch("suspended"), "active" ],
      "platform@browser.example.test" => [ "Platform", nil, "active" ]
    }.each do |address, (name, tenant, status, role_key)|
      user = User.find_or_initialize_by(email_address: address)
      role = tenant.roles.find_by!(system_key: role_key) if role_key
      user.permission_overrides.destroy_all
      user.update!(first_name: name, last_name: "Khan", organization: tenant,
        role: role, account_scope: tenant ? "organization" : "platform", status: status,
        verified_at: Time.current, password: "browser-test-password-04")
      user.sessions.find_each(&:destroy!)
    end
    organizations.each_value do |tenant|
      tenant.roles.where(system_key: nil).find_each(&:destroy!)
      Roles::ProvisionDefaultsService::DEFAULTS.each do |system_key, (_name, keys)|
        tenant.roles.find_by!(system_key: system_key).permissions = Permission.where(key: keys)
      end
    end

    # Employee directory fixture. Harbor Works starts every run with no employees or classifications and an unlocked
    # USD currency, so the browser journeys assert only on the records they create.
    harbor = organizations.fetch("active")
    harbor.employees.find_each(&:destroy!)
    harbor.job_titles.find_each(&:destroy!)
    harbor.departments.find_each(&:destroy!)
    harbor.update!(reporting_currency: "USD", reporting_currency_locked_at: nil)

    # Compensation analytics fixture. Cedar Works holds exactly these employees, so the browser spec can assert
    # exact results. Harbor Works stays untouched for the employee directory specs.
    cedar = organizations.fetch("foreign")
    cedar.update!(reporting_currency: "USD")
    analytics_employees = [
      [ "CEDAR-001", "Ayesha", "Raza", "PK", "Software Engineer", "Engineering", "full_time", "active", "60000.00" ],
      [ "CEDAR-002", "Bilal", "Shah", "PK", "Software Engineer", "Engineering", "full_time", "active", "70000.00" ],
      [ "CEDAR-003", "Hina", "Iqbal", "PK", "Software Engineer", "Engineering", "part_time", "active", "68500.50" ],
      [ "CEDAR-004", "Omar", "Farooq", "PK", "Data Analyst", "Operations", "full_time", "active", "45000.00" ],
      [ "CEDAR-005", "Sana", "Javed", "PK", "Data Analyst", "Operations", "full_time", "inactive", "50000.00" ],
      [ "CEDAR-006", "Ella", "Hughes", "GB", "Software Engineer", "Engineering", "full_time", "active", "95000.00" ],
      [ "CEDAR-007", "Tom", "Reid", "GB", "Data Analyst", "Operations", "contractor", "active", "65000.00" ]
    ]
    cedar.employees.where.not(employee_code: analytics_employees.map(&:first)).destroy_all
    titles = analytics_employees.map { |row| row[4] }.uniq.to_h { |name| [ name, cedar.job_titles.find_or_create_by!(name: name) ] }
    departments = analytics_employees.map { |row| row[5] }.uniq
      .to_h { |name| [ name, cedar.departments.find_or_create_by!(name: name) ] }
    analytics_employees.each do |code, first_name, last_name, country_code, title, department, type, status, salary|
      cedar.employees.find_or_initialize_by(employee_code: code).update!(first_name: first_name, last_name: last_name,
        work_email: nil, country_code: country_code, job_title: titles.fetch(title),
        department: departments.fetch(department), employment_type: type, employment_status: status,
        hire_date: nil, annual_gross_base_salary: salary)
    end
    Organizations::LockReportingCurrencyService.call(organization: cedar)
  end
  [ registration_email, recovery_email, *invitee_emails ].each do |address|
    path = Rails.root.join("tmp/e2e-mail", address)
    File.delete(path) if path.exist?
  end
when "onboarding_state"
  admin = User.find_by!(email_address: registration_email)
  tenant = admin.organization
  puts({
    status: tenant.status,
    verified: admin.verified_at?,
    initial_admin: tenant.initial_admin_id == admin.id,
    role: admin.role.name,
    default_roles: tenant.roles.order(:name).pluck(:name)
  }.to_json)
when "expire_invitation"
  Invitation.where(email_address: ARGV.fetch(1), status: "pending").sole.update!(expires_at: 1.minute.ago)
when "invitation_state"
  address = ARGV.fetch(1)
  puts({ statuses: Invitation.where(email_address: address).order(:id).pluck(:status),
         account: User.exists?(email_address: address) }.to_json)
when "user_id"
  puts User.find_by!(email_address: ARGV.fetch(1)).id
when "expire", "revoke"
  session = User.find_by!(email_address: email).sessions.order(:id).last!
  if ARGV.fetch(0) == "expire"
    session.update!(expires_at: 1.second.ago)
  else
    session.update!(revoked_at: Time.current)
  end
else
  abort "Unsupported E2E fixture operation."
end
