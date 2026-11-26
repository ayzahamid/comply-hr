class Dashboard::WorkforceService < ApplicationService
  # scope is the caller's employee policy scope. context supplies the tenant and effective permissions.
  # Recent employees need employee read access. The salary summary needs compensation analytics access and is
  # aggregated only for callers who hold it.
  def call(scope:, context:)
    organization_id = context.organization_id
    raise Pundit::NotAuthorizedError unless organization_id && context.permissions.include?("analytics.workforce.read")

    include_salary = context.permissions.include?("analytics.compensation.read")
    result = Dashboard::WorkforceRepository.call(scope: scope, organization_id: organization_id,
      include_recent: context.permissions.include?("employees.read"), include_salary: include_salary)
    salary = result.delete(:salary)
    result[:compensation] = compensation(salary, organization_id) if include_salary
    result
  end

  private

  def compensation(salary, organization_id)
    organization = Organization.find(organization_id)
    money = ->(amount) { Compensation::FormatMoneyService.call(amount: amount, scale: organization.currency_scale) }
    { currency: organization.reporting_currency, total: money.call(salary[:total]),
      average: money.call(salary[:average]) }
  end
end
