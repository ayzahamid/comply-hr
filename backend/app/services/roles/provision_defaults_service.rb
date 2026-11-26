class Roles::ProvisionDefaultsService < ApplicationService
  DEFAULTS = {
    Role::ADMIN_KEY => [ "Organization Admin", Authorization::Catalog::ORGANIZATION_KEYS ],
    "hr_generalist" => [ "HR Generalist", %w[
      classifications.read employees.read employees.create employees.update_general employees.delete
      compensation.read compensation.update analytics.workforce.read analytics.compensation.read
    ] ],
    "hr_coordinator" => [ "HR Coordinator", %w[
      classifications.read employees.read employees.update_general analytics.workforce.read
    ] ]
  }.freeze

  def call(organization:)
    organization.with_lock(requires_new: true) do
      Authorization::SyncCatalogService.call
      permissions = Permission.where(scope: "organization").index_by(&:key)
      DEFAULTS.each do |system_key, (name, keys)|
        role = organization.roles.find_or_initialize_by(system_key: system_key)
        next if role.persisted? && !role.protected_admin?

        role.name = name
        role.save!
        role.permissions = permissions.values_at(*keys)
      end
    end
  end
end
