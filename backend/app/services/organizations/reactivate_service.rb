class Organizations::ReactivateService < ApplicationService
  def call(organization_id:, actor: nil, reason_code: nil)
    Organizations::LifecycleTransition.call(organization_id: organization_id, action: :reactivate, actor: actor, reason_code: reason_code)
  end
end
