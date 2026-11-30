class Api::V1::Platform::OrganizationsController < Api::V1::AuthorizedController
  around_action :protect_search_logs, only: :index, if: -> { params[:q].present? }
  before_action :set_organization, except: :index
  after_action :verify_policy_scoped

  rescue_from Organizations::InvalidTransitionError do
    render_error(:conflict, "invalid_transition", "The organization status changed. Refresh and try again.")
  end

  def index
    authorize [ :platform, Organization ]
    @organizations = Organizations::ListService.call(scope: policy_scope([ :platform, Organization ]),
      filters: query_params(:q, :status, :page, :per_page))
  end

  def show
    authorize [ :platform, @organization ]
  end

  def users
    authorize [ :platform, @organization ]
    @members = Platform::OrganizationMembersService.call(organization: @organization,
      filters: query_params(:page, :per_page))
  end

  def approve
    authorize [ :platform, @organization ]
    @organization = Organizations::ApproveService.call(organization_id: @organization.id, actor: current_user,
      reason_code: reason_code)
    render :show
  end

  def reject
    authorize [ :platform, @organization ]
    @organization = Organizations::RejectService.call(organization_id: @organization.id, actor: current_user,
      reason_code: reason_code)
    render :show
  end

  def suspend
    authorize [ :platform, @organization ]
    @organization = Organizations::SuspendService.call(organization_id: @organization.id, actor: current_user,
      reason_code: reason_code)
    render :show
  end

  def reactivate
    authorize [ :platform, @organization ]
    @organization = Organizations::ReactivateService.call(organization_id: @organization.id, actor: current_user,
      reason_code: reason_code)
    render :show
  end

  private

  def set_organization
    # Without platform read access the scope is empty, so check it first to answer 403 rather than 404.
    authorize [ :platform, Organization ], :index?
    @organization = policy_scope([ :platform, Organization ]).find(params[:id])
  end

  def reason_code
    body_params.permit(:reason_code)[:reason_code]
  end
end
