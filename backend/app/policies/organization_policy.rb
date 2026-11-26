class OrganizationPolicy < ApplicationPolicy
  def show?
    own_organization? && allowed?("organization.read")
  end

  def update?
    own_organization? && allowed?("organization.update")
  end

  private

  def own_organization?
    @context.organization_id.present? && @record.id == @context.organization_id
  end
end
