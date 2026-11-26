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

  def self.effective_keys(grants)
    grants.select { |key| PREREQUISITES.fetch(key, []).all? { |dependency| granted?(dependency, grants) } }.to_set
  end

  def self.granted?(key, grants)
    grants.include?(key) && PREREQUISITES.fetch(key, []).all? { |dependency| granted?(dependency, grants) }
  end
  private_class_method :granted?
end
