# Runs a tenant data write in one transaction after rechecking the actor and its effective permissions.
# Unlike AccessChangeService it changes no one's access, so it skips the administrator guard and takes the
# organization lock only when asked, for writes that must serialize with reporting currency changes.
class Authorization::TenantWriteService < ApplicationService
  def call(actor:, permission:, lock: false)
    raise Pundit::NotAuthorizedError unless actor&.account_organization? && actor.organization_id

    Organization.transaction(requires_new: true) do
      organization = Organization.find(actor.organization_id)
      organization.lock! if lock
      current_actor = User.find_by(id: actor.id, organization_id: organization.id, account_scope: "organization")
      raise Pundit::NotAuthorizedError unless current_actor

      current_actor.organization = organization
      delegation = Authorization::Delegation.new(current_actor, Authorization::ResolvePermissionsService.call(user: current_actor))
      delegation.require_keys!([ permission ])
      yield organization, delegation
    end
  end
end
