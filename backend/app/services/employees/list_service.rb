class Employees::ListService < ApplicationService
  PARAMETERS = %w[
    q country_code department_id job_title_id employment_type employment_status page per_page sort direction
  ].freeze
  FILTERS = %w[country_code department_id job_title_id employment_type employment_status].freeze
  DIRECTIONS = %w[asc desc].freeze
  MAX_QUERY_LENGTH = 150

  # scope is the caller's policy scope. context supplies the caller's tenant and effective permissions.
  def call(scope:, context:, filters:)
    filters = filters.to_h.stringify_keys
    compensation = context.permissions.include?("compensation.read")
    # A sensitive sort is an authorization failure before any value is validated.
    raise Pundit::NotAuthorizedError if filters["sort"] == "salary" && !compensation

    sort = filters.fetch("sort", "name")
    direction = filters.fetch("direction", "asc")
    query = filters["q"].is_a?(String) ? filters["q"].strip.presence : filters["q"]
    facets = filters.slice(*FILTERS).reject { |_key, value| value == "" }
    facets["country_code"] = facets["country_code"].strip.upcase if facets["country_code"].is_a?(String)
    pagination = Pagination.from(filters.symbolize_keys)

    reject_input! unless known_parameters?(filters)
    reject_input! unless valid_query?(query)
    reject_input! unless valid_facets?(facets, context)
    reject_input! unless valid_sort?(sort, direction)
    reject_input! unless pagination.valid?

    employees = Employees::SearchRepository.call(scope: scope, query: query, filters: facets, sort: sort,
      direction: direction)
    result = pagination.paginate(employees)
    # The projection follows the count, which cannot take a column list.
    result.with(records: result.records.select(Employees::SearchRepository.columns(include_salary: compensation)))
  end

  private

  def known_parameters?(filters)
    (filters.keys - PARAMETERS).empty? && filters.values.all?(String)
  end

  def valid_query?(query)
    query.nil? || query.length <= MAX_QUERY_LENGTH
  end

  def valid_facets?(facets, context)
    valid_country?(facets["country_code"]) &&
      valid_classification?(Department, facets["department_id"], context) &&
      valid_classification?(JobTitle, facets["job_title_id"], context) &&
      valid_enum?(Employee.employment_types, facets["employment_type"]) &&
      valid_enum?(Employee.employment_statuses, facets["employment_status"])
  end

  def valid_country?(country_code)
    country_code.nil? || Organization::COUNTRY_CODES.include?(country_code)
  end

  # A missing or foreign classification is the same invalid filter, so its existence elsewhere never leaks.
  def valid_classification?(model, value, context)
    return true if value.nil?

    value.match?(/\A\d{1,18}\z/) && model.exists?(id: value.to_i, organization_id: context.organization_id)
  end

  def valid_enum?(values, value)
    value.nil? || values.key?(value)
  end

  def valid_sort?(sort, direction)
    Employees::SearchRepository::SORTS.key?(sort) && DIRECTIONS.include?(direction)
  end
end
