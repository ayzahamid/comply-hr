class Organizations::LifecycleTransition < ApplicationService
  TRANSITIONS = {
    approve: [ "pending", "active" ],
    reject: [ "pending", "rejected" ],
    suspend: [ "active", "suspended" ],
    reactivate: [ "suspended", "active" ]
  }.freeze
  private_constant :TRANSITIONS

  def call(organization_id:, action:)
    from, to = TRANSITIONS.fetch(action)
    Organization.transaction do
      organization = Organization.lock.find(organization_id)
      unless organization.status == from
        raise Organizations::InvalidTransitionError, "Cannot #{action} an organization with status #{organization.status}"
      end

      organization.update!(status: to, status_changed_at: Time.current)
      organization
    end
  end
end
