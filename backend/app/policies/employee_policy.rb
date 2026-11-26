class EmployeePolicy < ApplicationPolicy
  class Scope < ApplicationPolicy::Scope
  end

  def index?
    allowed?("employees.read")
  end

  def show?
    owns_record? && index?
  end

  # The resolver grants employees.create only with its compensation.update prerequisite.
  def create?
    allowed?("employees.create")
  end

  def update?
    owns_record? && allowed?("employees.update_general")
  end

  def update_compensation?
    owns_record? && allowed?("compensation.update")
  end

  def destroy?
    owns_record? && allowed?("employees.delete")
  end

  # Salary values, the currency, and salary sorting appear only with this permission.
  def read_compensation?
    allowed?("compensation.read")
  end
end
