# Headless policy for tenant reports. Platform accounts have no tenant and are always denied.
class AnalyticsPolicy < ApplicationPolicy
  # Limits report populations to the caller's tenant employees.
  class Scope < ApplicationPolicy::Scope
  end

  def compensation?
    tenant? && allowed?("analytics.compensation.read")
  end

  def workforce?
    tenant? && allowed?("analytics.workforce.read")
  end

  private

  def tenant?
    @context.organization_id.present?
  end
end
