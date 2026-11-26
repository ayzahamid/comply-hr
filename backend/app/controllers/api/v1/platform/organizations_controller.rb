class Api::V1::Platform::OrganizationsController < Api::V1::AuthorizedController
  around_action :protect_search_logs, only: :index, if: -> { params[:q].present? }
  after_action :verify_policy_scoped

  rescue_from Organizations::InvalidTransitionError do
    render_error(:conflict, "invalid_transition", "The organization status changed. Refresh and try again.")
  end

  def index
    authorize [ :platform, Organization ], :index?
    scope = policy_scope([ :platform, Organization ])
    query, status = params.values_at(:q, :status)
    invalid_parameters! unless (query.nil? || (query.is_a?(String) && query.length <= 150)) &&
      (status.nil? || status == "" || Organization.statuses.key?(status))

    page, per_page = pagination
    result = Organizations::SearchRepository.call(scope: scope, query: query&.strip, status: status,
      page: page, per_page: per_page)
    render json: { data: result.fetch(:rows).map { |row| PlatformOrganizationSerializer.call(row) }, meta: result.fetch(:meta) }
  end

  def show
    render_organization(authorized_organization)
  end

  def approve
    transition(Organizations::ApproveService)
  end

  def reject
    transition(Organizations::RejectService)
  end

  def suspend
    transition(Organizations::SuspendService)
  end

  def reactivate
    transition(Organizations::ReactivateService)
  end

  private

  def protect_search_logs(&action)
    Rails.logger.silence(Logger::INFO, &action)
  end

  def authorized_organization
    authorize [ :platform, Organization ], :index?
    organization = policy_scope([ :platform, Organization ]).find(params[:id])
    authorize [ :platform, organization ]
  end

  def transition(service)
    organization = authorized_organization
    fields = json_fields!("reason_code")
    render_organization(service.call(organization_id: organization.id, actor: Current.user, reason_code: fields["reason_code"]))
  end

  def render_organization(organization)
    render json: { data: PlatformOrganizationSerializer.call(organization, details: true) }
  end
end
