class Organizations::ApproveService < ApplicationService
  def call(organization_id:)
    Organizations::LifecycleTransition.call(organization_id: organization_id, action: :approve)
  end
end
