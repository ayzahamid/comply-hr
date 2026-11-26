module Authorization::Catalog
  ORGANIZATION_KEYS = %w[
    organization.read organization.update classifications.read classifications.manage
    employees.read employees.create employees.update_general employees.delete
    compensation.read compensation.update analytics.workforce.read analytics.compensation.read
    users.read users.invite users.manage roles.read roles.manage audit_logs.read
  ].freeze
  PLATFORM_KEYS = %w[
    platform.organizations.read platform.organizations.review platform.organizations.manage_status
    platform.users.read platform.impersonation.start platform.audit_logs.read
  ].freeze
  KEYS_BY_SCOPE = { "organization" => ORGANIZATION_KEYS, "platform" => PLATFORM_KEYS }.freeze
  ADMIN_ONLY = %w[users.invite users.manage roles.manage].freeze

  PREREQUISITES = {
    "organization.update" => %w[organization.read],
    "classifications.manage" => %w[classifications.read],
    "employees.create" => %w[employees.read classifications.read compensation.update],
    "employees.update_general" => %w[employees.read classifications.read],
    "employees.delete" => %w[employees.read],
    "compensation.read" => %w[employees.read],
    "compensation.update" => %w[compensation.read],
    "analytics.compensation.read" => %w[compensation.read],
    "users.invite" => %w[users.read],
    "users.manage" => %w[users.read],
    "roles.manage" => %w[roles.read users.read],
    "platform.organizations.review" => %w[platform.organizations.read],
    "platform.organizations.manage_status" => %w[platform.organizations.read],
    "platform.impersonation.start" => %w[platform.organizations.read platform.users.read]
  }.freeze

  # Display metadata in presentation order: group, label, description.
  DETAILS = {
    "employees.read" => [ "Employees", "View employees", "See employee directory records without salaries." ],
    "employees.create" => [ "Employees", "Add employees", "Create employee records, including their starting salary." ],
    "employees.update_general" => [ "Employees", "Edit employee details",
      "Update names, contact details, country, job title, and employment status." ],
    "employees.delete" => [ "Employees", "Delete employees", "Remove employee records from the directory." ],
    "compensation.read" => [ "Compensation", "View compensation", "See employee salaries." ],
    "compensation.update" => [ "Compensation", "Edit compensation", "Change employee salaries." ],
    "analytics.workforce.read" => [ "Analytics", "View workforce analytics",
      "See headcount and distribution reports without salaries." ],
    "analytics.compensation.read" => [ "Analytics", "View salary insights",
      "See salary minimums, maximums, averages, and distributions." ],
    "users.read" => [ "Team management", "View team members", "See who can sign in to the organization." ],
    "users.invite" => [ "Team management", "Invite team members", "Send, resend, and revoke invitations." ],
    "users.manage" => [ "Team management", "Manage team members", "Change roles and deactivate or reactivate accounts." ],
    "roles.read" => [ "Roles and permissions", "View roles and permissions",
      "See roles and individual permission settings." ],
    "roles.manage" => [ "Roles and permissions", "Manage roles and permissions",
      "Create and edit roles and individual permissions." ],
    "classifications.read" => [ "Departments and job titles", "View departments and job titles",
      "See the department and job title lists used on employee records." ],
    "classifications.manage" => [ "Departments and job titles", "Manage departments and job titles",
      "Add, rename, and remove departments and job titles." ],
    "organization.read" => [ "Organization settings", "View organization settings",
      "See the organization name, industry, country, and reporting currency." ],
    "organization.update" => [ "Organization settings", "Edit organization settings",
      "Change the organization name, industry, country, and reporting currency." ],
    "audit_logs.read" => [ "Audit", "View audit history", "See the record of administrative changes." ]
  }.freeze

  def self.effective_keys(grants)
    grants.select { |key| PREREQUISITES.fetch(key, []).all? { |dependency| granted?(dependency, grants) } }.to_set
  end

  def self.granted?(key, grants)
    grants.include?(key) && PREREQUISITES.fetch(key, []).all? { |dependency| granted?(dependency, grants) }
  end
  private_class_method :granted?
end
