class Roles::DeleteService < ApplicationService
  def call(actor:, role_id:)
    Authorization::AccessChangeService.call(actor: actor, permission: "roles.manage") do |organization, delegation|
      role = organization.roles.find(role_id)
      if role.system_key? || role.users.exists? || role.invitations.pending.exists?
        raise Authorization::ChangeError.new("role_in_use", "Built-in roles and roles with members or outstanding invitations cannot be deleted.")
      end

      keys = Authorization::OrganizationGrants.role_keys(role)
      delegation.require_keys!(keys)
      role.destroy!
      Audit::RecordService.call(action: "roles.deleted", resource: role, organization: organization,
        actor: delegation.actor, metadata: { before: keys.sort })
      role
    end
  end
end
