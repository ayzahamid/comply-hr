class Compensation::AnalyticsService < ApplicationService
  FILTERS = %w[country_code job_title_id department_id employment_type employment_status].freeze
  MAX_ID = 2_147_483_647
  MONEY = %i[minimum maximum average median total].freeze

  # scope is the caller's employee policy scope. context supplies the tenant and effective permissions.
  # Filters are optional and combine with AND. The default population covers every employment status.
  def call(scope:, context:, params:)
    organization_id = context.organization_id
    unless organization_id && context.permissions.include?("analytics.compensation.read")
      raise Pundit::NotAuthorizedError
    end

    filters = validated_filters(params.to_h.stringify_keys, organization_id)
    organization = Organization.find(organization_id)
    result = Compensation::AnalyticsRepository.call(scope: scope.where(filters), scale: organization.currency_scale)
    present(result, organization)
  end

  private

  def validated_filters(params, organization_id)
    invalid! unless known_parameters?(params)

    filters = params.reject { |_key, value| value == "" }
    filters["country_code"] = filters["country_code"].strip.upcase if filters.key?("country_code")
    %w[job_title_id department_id].each { |key| filters[key] = integer(filters[key]) if filters.key?(key) }

    invalid! unless valid_country?(filters["country_code"]) &&
      valid_classification?(JobTitle, filters, "job_title_id", organization_id) &&
      valid_classification?(Department, filters, "department_id", organization_id) &&
      valid_enum?(Employee.employment_types, filters["employment_type"]) &&
      valid_enum?(Employee.employment_statuses, filters["employment_status"])
    filters
  end

  def known_parameters?(params)
    (params.keys - FILTERS).empty? && params.values.all?(String)
  end

  def valid_country?(country_code)
    country_code.nil? || Organization::COUNTRY_CODES.include?(country_code)
  end

  # A missing or foreign classification is the same invalid filter, so its existence elsewhere never leaks.
  def valid_classification?(model, filters, key, organization_id)
    return true unless filters.key?(key)

    id = filters[key]
    id&.between?(1, MAX_ID) && model.exists?(id: id, organization_id: organization_id)
  end

  def valid_enum?(values, value)
    value.nil? || values.key?(value)
  end

  def integer(value)
    value.to_i if value.match?(/\A\d{1,10}\z/)
  end

  def present(result, organization)
    scale = organization.currency_scale
    money = ->(amount) { Compensation::FormatMoneyService.call(amount: amount, scale: scale) }
    result.merge(
      currency: organization.reporting_currency,
      **MONEY.index_with { |key| money.call(result[key]) },
      distribution: result[:distribution].map { |bucket| bucket.merge(lower: money.call(bucket[:lower]), upper: money.call(bucket[:upper])) },
      by_country: result[:by_country].map { |row| row.merge(average: money.call(row[:average])) },
      by_job_title: result[:by_job_title].map { |row| row.merge(average: money.call(row[:average])) }
    )
  end

  def invalid!
    raise Authorization::ChangeError.new("validation_failed", "Check the filter values.")
  end
end
