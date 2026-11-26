class InvitationPolicy < ApplicationPolicy
  class Scope < ApplicationPolicy::Scope
  end

  def index?
    allowed?("users.read")
  end

  def create?
    allowed?("users.invite")
  end

  def resend?
    owns_record? && create?
  end
  alias_method :destroy?, :resend?
end
