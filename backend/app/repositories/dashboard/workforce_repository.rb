class Dashboard::WorkforceRepository < ApplicationRepository
  SALARY = "employees.annual_gross_base_salary".freeze
  TOP_COUNTRIES = 10
  RECENT = 5

  # scope is the tenant's employee relation. Salary aggregates are selected only when include_salary is true,
  # and recent rows never read the salary column.
  def call(scope:, organization_id:, include_recent:, include_salary:)
    result = headcount(scope, include_salary).merge(
      departments: Department.where(organization_id: organization_id).count,
      by_country: by_country(scope),
      by_department: by_department(scope)
    )
    result[:recent_employees] = recent_employees(scope) if include_recent
    result
  end

  private

  def headcount(scope, include_salary)
    columns = [ "COUNT(*)", "COUNT(*) FILTER (WHERE employees.employment_status = 'active')",
      "COUNT(DISTINCT employees.country_code)" ]
    columns += [ "SUM(#{SALARY})", "AVG(#{SALARY})" ] if include_salary
    total, active, countries, salary_total, salary_average = scope.pick(*columns.map { |column| Arel.sql(column) })
    result = { total_employees: total, active_employees: active, countries: countries }
    result[:salary] = { total: salary_total, average: salary_average } if include_salary
    result
  end

  def by_country(scope)
    scope.group(:country_code).pluck(:country_code, Arel.sql("COUNT(*)"))
      .map { |code, count| { country_code: code, country_name: country_name(code), employee_count: count } }
      .sort_by { |row| [ -row[:employee_count], row[:country_name], row[:country_code] ] }
      .first(TOP_COUNTRIES)
  end

  def by_department(scope)
    scope.left_joins(:department).group("departments.id", "departments.name")
      .order(Arel.sql("COUNT(*) DESC"), Arel.sql("departments.name NULLS LAST"), "departments.id")
      .pluck("departments.id", "departments.name", Arel.sql("COUNT(*)"))
      .map { |id, name, count| { department: id && { id: id, name: name }, employee_count: count } }
  end

  def recent_employees(scope)
    scope.joins(:job_title).order(created_at: :desc, id: :desc).limit(RECENT)
      .pluck("employees.id", :first_name, :last_name, "job_titles.id", "job_titles.name", :country_code,
        "employees.created_at")
      .map do |id, first_name, last_name, job_title_id, job_title_name, country_code, created_at|
        { id: id, full_name: "#{first_name} #{last_name}", job_title: { id: job_title_id, name: job_title_name },
          country_name: country_name(country_code), created_at: created_at }
      end
  end

  def country_name(code)
    country = ISO3166::Country.new(code)
    country ? country.common_name || country.iso_short_name : code
  end
end
