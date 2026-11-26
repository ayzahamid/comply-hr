class Organizations::ListService < ApplicationService
  MAX_QUERY_LENGTH = 150

  def call(scope:, filters:)
    query = filters[:q]
    status = filters[:status]
    pagination = Pagination.from(filters)

    reject_input! unless valid_query?(query)
    reject_input! unless valid_status?(status)
    reject_input! unless pagination.valid?

    organizations = Organizations::SearchRepository.call(scope: scope, query: query&.strip, status: status)
    pagination.paginate(organizations)
  end

  private

  def valid_query?(query)
    query.nil? || (query.is_a?(String) && query.length <= MAX_QUERY_LENGTH)
  end

  # An empty status means any status.
  def valid_status?(status)
    status.nil? || status == "" || Organization.statuses.key?(status)
  end
end
