class RolePolicy < ApplicationPolicy
  class Scope < ApplicationPolicy::Scope
  end

  def index?
    allowed?("roles.read")
  end

  def show?
    owns_record? && index?
  end

  def create?
    allowed?("roles.manage")
  end

  def update?
    owns_record? && create?
  end

  alias_method :destroy?, :update?
end
