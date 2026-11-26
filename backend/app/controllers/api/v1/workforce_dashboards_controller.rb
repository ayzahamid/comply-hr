class Api::V1::WorkforceDashboardsController < Api::V1::AuthorizedController
  after_action :verify_policy_scoped

  def show
    authorize :analytics, :workforce?
    @overview = Dashboard::WorkforceService.call(scope: policy_scope(Employee, policy_scope_class: AnalyticsPolicy::Scope),
      context: pundit_user)
  end
end
