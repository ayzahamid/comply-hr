class Organizations::SuspendService < ApplicationService
  def call(organization_id:, actor: nil, reason_code: nil)
    Organizations::LifecycleTransition.call(organization_id: organization_id, action: :suspend, actor: actor, reason_code: reason_code)
  end
end
