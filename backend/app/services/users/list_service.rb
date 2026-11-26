class Users::ListService < ApplicationService
  MAX_QUERY_LENGTH = 150
  DIRECTIONS = %w[asc desc].freeze

  def call(scope:, organization_id:, filters:)
    query = filters[:q]
    status = filters[:status]
    role_id = role_id_from(filters[:role_id])
    sort = filters[:sort] || "name"
    direction = filters[:direction] || "asc"
    pagination = Pagination.from(filters)

    reject_input! unless valid_query?(query)
    reject_input! unless valid_status?(status)
    reject_input! unless Users::SearchRepository::SORTS.key?(sort) && DIRECTIONS.include?(direction)
    reject_input! unless role_id.nil? || Role.exists?(id: role_id, organization_id: organization_id)
    reject_input! unless pagination.valid?

    users = Users::SearchRepository.call(scope: scope, query: query&.strip, status: status, role_id: role_id,
      sort: sort, direction: direction)
    pagination.paginate(users)
  end

  private

  def valid_query?(query)
    query.nil? || (query.is_a?(String) && query.length <= MAX_QUERY_LENGTH)
  end

  # An empty status means any status.
  def valid_status?(status)
    status.nil? || status == "" || User.statuses.key?(status)
  end

  # A role ID that is not a whole number is ignored rather than rejected, as the list has always done.
  def role_id_from(value)
    Integer(value.to_s, 10, exception: false) unless value.nil?
  end
end
