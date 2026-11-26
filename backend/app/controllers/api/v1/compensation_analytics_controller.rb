class Api::V1::CompensationAnalyticsController < Api::V1::AuthorizedController
  after_action :verify_policy_scoped

  def show
    authorize :analytics, :compensation?
    @report = Compensation::AnalyticsService.call(scope: policy_scope(Employee, policy_scope_class: AnalyticsPolicy::Scope),
      context: pundit_user, params: query_params(*Compensation::AnalyticsService::FILTERS))
  end
end
