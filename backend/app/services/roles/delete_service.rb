class Roles::DeleteService < ApplicationService
  def call(actor:, role_id:)
    Authorization::AccessChangeService.call(actor: actor, permission: "roles.manage") do |organization, delegation|
      role = organization.roles.find(role_id)
      if role.system_key? || role.users.exists?
        raise Authorization::ChangeError.new("role_in_use", "Built-in and assigned roles cannot be deleted.")
      end

      delegation.require_keys!(Authorization::OrganizationGrants.role_keys(role))
      role.destroy!
    end
  end
end
