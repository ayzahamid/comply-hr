class Platform::ImpersonationPolicy < ApplicationPolicy
  START = "platform.impersonation.start".freeze

  # An impersonating context holds no platform grants, so a nested start is refused here as well.
  def create?
    !@context.impersonating? && allowed?(START)
  end

  # Exit belongs to the impersonated session itself.
  def destroy?
    @context.impersonating?
  end
end
