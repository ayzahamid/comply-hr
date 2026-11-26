class UserPolicy < ApplicationPolicy
  class Scope < ApplicationPolicy::Scope
    def resolve
      super.where(account_scope: "organization")
    end
  end

  def index?
    allowed?("users.read")
  end

  def show?
    tenant_user? && index?
  end

  def update?
    tenant_user? && allowed?("users.manage")
  end

  def update_role?
    tenant_user? && allowed?("users.manage")
  end

  def show_permissions?
    tenant_user? && allowed?("users.read") && allowed?("roles.read")
  end

  def update_permissions?
    tenant_user? && allowed?("roles.manage")
  end

  private

  def tenant_user?
    @record.account_organization? && owns_record?
  end
end
