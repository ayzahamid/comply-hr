class Current < ActiveSupport::CurrentAttributes
  attribute :session, :request_id

  # user is always the signed-in actor. effective_user is the impersonation target while one is active.
  delegate :user, :effective_user, to: :session, allow_nil: true
end
