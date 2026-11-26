class Organizations::ReactivateService < ApplicationService
  def call(organization_id:)
    Organizations::LifecycleTransition.call(organization_id: organization_id, action: :reactivate)
  end
end
