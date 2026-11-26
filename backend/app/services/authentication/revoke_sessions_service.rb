class Authentication::RevokeSessionsService < ApplicationService
  def call(scope:, revoked_at: Time.current)
    scope.where(revoked_at: nil).find_each { |session| session.update!(revoked_at: revoked_at) }
  end
end
