db = ActiveRecord::Base.connection_db_config
unless Rails.env.test? && db.database == "comply_hr_e2e" && db.host == "127.0.0.1" &&
    ActiveRecord::Base.lease_connection.select_value("SELECT current_database()") == "comply_hr_e2e"
  abort "Refusing to modify records outside the isolated E2E database."
end

email = "amina@browser.example.test"

case ARGV.fetch(0)
when "seed"
  User.transaction do
    tenants = { "active" => "Harbor Works", "pending" => "Juniper Works", "suspended" => "Maple Works" }
    organizations = tenants.to_h do |status, name|
      organization = Organization.find_or_initialize_by(slug: "browser-#{status}")
      organization.update!(name: name, industry: "Technology", country_code: "PK", status: status)
      [ status, organization ]
    end

    {
      email => [ "Amina", organizations.fetch("active"), "active" ],
      "inactive@browser.example.test" => [ "Inactive", organizations.fetch("active"), "inactive" ],
      "pending@browser.example.test" => [ "Pending", organizations.fetch("pending"), "active" ],
      "suspended@browser.example.test" => [ "Suspended", organizations.fetch("suspended"), "active" ],
      "platform@browser.example.test" => [ "Platform", nil, "active" ]
    }.each do |address, (name, tenant, status)|
      user = User.find_or_initialize_by(email_address: address)
      user.update!(first_name: name, last_name: "Khan", organization: tenant,
        account_scope: tenant ? "organization" : "platform", status: status,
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
