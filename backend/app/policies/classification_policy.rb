# Departments and job titles share one permission pair.
class ClassificationPolicy < ApplicationPolicy
  class Scope < ApplicationPolicy::Scope
  end

  def index?
    allowed?("classifications.read")
  end

  def create?
    allowed?("classifications.manage")
  end

  def update?
    owns_record? && create?
  end

  alias_method :destroy?, :update?
end
