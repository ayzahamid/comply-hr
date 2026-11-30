class Api::V1::Platform::OverviewController < Api::V1::AuthorizedController
  after_action :verify_policy_scoped

  def show
    authorize [ :platform, Organization ], :index?
    @overview = Platform::OverviewService.call(scope: policy_scope([ :platform, Organization ]))
  end
end
