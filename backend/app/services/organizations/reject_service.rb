class Organizations::RejectService < ApplicationService
  def call(organization_id:)
    Organizations::LifecycleTransition.call(organization_id: organization_id, action: :reject)
  end
end
