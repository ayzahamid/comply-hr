class Organizations::SuspendService < ApplicationService
  def call(organization_id:)
    Organizations::LifecycleTransition.call(organization_id: organization_id, action: :suspend)
  end
end
