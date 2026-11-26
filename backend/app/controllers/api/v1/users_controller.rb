class Api::V1::UsersController < Api::V1::AuthorizedController
  around_action :protect_search_logs, only: :index, if: -> { params[:q].present? }
  after_action :verify_policy_scoped

  def index
    authorize User
    query, status, role_id, sort, direction = params.values_at(:q, :status, :role_id, :sort, :direction)
    sort ||= "name"
    direction ||= "asc"
    role_id = Integer(role_id.to_s, 10, exception: false) unless role_id.nil?
    invalid_parameters! unless (query.nil? || (query.is_a?(String) && query.length <= 150)) &&
      (status.nil? || status == "" || User.statuses.key?(status)) &&
      Users::SearchRepository::SORTS.key?(sort) && %w[asc desc].include?(direction) &&
      (role_id.nil? || Role.exists?(id: role_id, organization_id: pundit_user.organization_id))

    page, per_page = pagination
    result = Users::SearchRepository.call(scope: policy_scope(User), query: query&.strip, status: status,
      role_id: role_id, sort: sort, direction: direction, page: page, per_page: per_page)
    render json: { data: result.fetch(:rows).map { |user| TeamMemberSerializer.call(user) }, meta: result.fetch(:meta) }
  end

  def show
    render json: { data: TeamMemberSerializer.call(authorize(policy_scope(User).find(params[:id]))) }
  end

  def update
    user = authorize policy_scope(User).find(params[:id])
    status = json_fields!("status")["status"]
    invalid_parameters! unless %w[active inactive].include?(status)

    user = Users::ChangeStatusService.call(actor: Current.user, user_id: user.id, status: status)
    render json: { data: TeamMemberSerializer.call(user) }
  end
end
