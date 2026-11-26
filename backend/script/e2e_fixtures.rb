db = ActiveRecord::Base.connection_db_config
unless Rails.env.test? && db.database == "comply_hr_e2e" && db.host == "127.0.0.1" &&
    ActiveRecord::Base.lease_connection.select_value("SELECT current_database()") == "comply_hr_e2e"
  abort "Refusing to modify records outside the isolated E2E database."
end

email = "amina@browser.example.test"

case ARGV.fetch(0)
when "seed"
  User.transaction do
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
      "generalist@browser.example.test" => [ "Noor", organizations.fetch("active"), "active", "hr_generalist" ],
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
  end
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
