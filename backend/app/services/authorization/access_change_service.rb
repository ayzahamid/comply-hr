class Authorization::AccessChangeService < ApplicationService
  def call(actor:, permission:)
    raise Pundit::NotAuthorizedError unless actor&.account_organization? && actor.organization_id

    organization = Organization.find(actor.organization_id)
    organization.with_lock(requires_new: true) do
      current_actor = User.find_by(id: actor.id, organization_id: organization.id, account_scope: "organization")
      raise Pundit::NotAuthorizedError unless current_actor

      current_actor.organization = organization
      permissions = Authorization::ResolvePermissionsService.call(user: current_actor)
      delegation = Authorization::Delegation.new(current_actor, permissions)
      delegation.require_keys!([ permission ])

      result = yield organization, delegation
      Authorization::RequireAdministratorService.call(organization: organization)
      result
    end
  end
end
