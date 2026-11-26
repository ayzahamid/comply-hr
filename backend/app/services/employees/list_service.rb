class Employees::ListService < ApplicationService
  PARAMETERS = %w[
    q country_code department_id job_title_id employment_type employment_status page per_page sort direction
  ].freeze
  DIRECTIONS = %w[asc desc].freeze
  MAX_QUERY_LENGTH = 150
  MAX_PAGE = 2_147_483_647
  MAX_PER_PAGE = 100

  # scope is the caller's policy scope. context supplies the caller's tenant and effective permissions.
  def call(scope:, context:, params:)
    params = params.to_h.stringify_keys
    compensation = context.permissions.include?("compensation.read")
    # A sensitive sort is an authorization failure before any value is validated.
    raise Pundit::NotAuthorizedError if params["sort"] == "salary" && !compensation

    sort = params.fetch("sort", "name")
    direction = params.fetch("direction", "asc")
    query = params["q"].is_a?(String) ? params["q"].strip.presence : params["q"]
    filters = params.slice("country_code", "department_id", "job_title_id", "employment_type", "employment_status")
      .reject { |_key, value| value == "" }
    filters["country_code"] = filters["country_code"].strip.upcase if filters["country_code"].is_a?(String)
    page = integer(params.fetch("page", "1"))
    per_page = integer(params.fetch("per_page", "25"))

    invalid! unless known_parameters?(params) && valid_query?(query) && valid_filters?(filters, context) &&
      valid_sort?(sort, direction) && valid_page?(page, per_page)

    Employees::SearchRepository.call(scope: scope, query: query, filters: filters, sort: sort, direction: direction,
      page: page, per_page: per_page, include_salary: compensation)
  end

  private

  def known_parameters?(params)
    (params.keys - PARAMETERS).empty? && params.values.all?(String)
  end

  def valid_query?(query)
    query.nil? || query.length <= MAX_QUERY_LENGTH
  end

  def valid_filters?(filters, context)
    valid_country?(filters["country_code"]) &&
      valid_classification?(Department, filters, "department_id", context) &&
      valid_classification?(JobTitle, filters, "job_title_id", context) &&
      valid_enum?(Employee.employment_types, filters["employment_type"]) &&
      valid_enum?(Employee.employment_statuses, filters["employment_status"])
  end

  def valid_country?(country_code)
    country_code.nil? || Organization::COUNTRY_CODES.include?(country_code)
  end

  # A missing or foreign classification is the same invalid filter, so its existence elsewhere never leaks.
  def valid_classification?(model, filters, key, context)
    return true unless filters.key?(key)

    id = integer(filters[key])
    id&.between?(1, MAX_PAGE) && model.exists?(id: id, organization_id: context.organization_id)
  end

  def valid_enum?(values, value)
    value.nil? || values.key?(value)
  end

  def valid_sort?(sort, direction)
    Employees::SearchRepository::SORTS.key?(sort) && DIRECTIONS.include?(direction)
  end

  def valid_page?(page, per_page)
    page&.between?(1, MAX_PAGE) && per_page&.between?(1, MAX_PER_PAGE)
  end

  def integer(value)
    value.to_i if value.is_a?(String) && value.match?(/\A\d{1,10}\z/)
  end

  def invalid!
    raise Authorization::ChangeError.new("validation_failed", "Check the search and filter values.")
  end
end
