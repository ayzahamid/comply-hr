# Platform-wide counts only. No employee fields or salary values leave this service.
class Platform::OverviewService < ApplicationService
  def call(scope:)
    by_status = scope.group(:status).count
    organizations = Organization.statuses.keys.index_with { |status| by_status.fetch(status, 0) }
    {
      organizations: { total: organizations.values.sum, **organizations.symbolize_keys },
      members: User.where(organization_id: scope.select(:id), account_scope: "organization").count,
      employees: Employee.where(organization_id: scope.select(:id)).count
    }
  end
end
