class Employees::SearchRepository < ApplicationRepository
  SORTS = {
    "name" => %i[first_name last_name],
    "code" => %i[employee_code],
    "country" => %i[country_code first_name last_name],
    "hire_date" => %i[hire_date],
    "created_at" => %i[created_at],
    "salary" => %i[annual_gross_base_salary]
  }.freeze
  SALARY_COLUMNS = %w[annual_gross_base_salary].freeze

  # Inputs are validated by Employees::ListService, including the caller's right to a salary sort.
  def call(scope:, query:, filters:, sort:, direction:, page:, per_page:, include_salary:)
    scope = scope.where(filters) if filters.any?
    if query
      term = "%#{ActiveRecord::Base.sanitize_sql_like(query)}%"
      scope = scope.where("employees.employee_code ILIKE :term OR " \
        "concat_ws(' ', employees.first_name, employees.last_name) ILIKE :term", term: term)
    end

    count = scope.count
    rows = scope.select(columns(include_salary)).preload(:job_title, :department).order(order(sort, direction))
      .offset((page - 1) * per_page).limit(per_page).to_a
    { rows: rows, meta: { page: page, per_page: per_page, total_count: count,
                         total_pages: (count + per_page - 1) / per_page } }
  end

  private

  # Callers without compensation access never load salary values into memory.
  def columns(include_salary)
    names = include_salary ? Employee.column_names : Employee.column_names - SALARY_COLUMNS
    names.map { |name| Employee.arel_table[name] }
  end

  def order(sort, direction)
    table = Employee.arel_table
    nodes = SORTS.fetch(sort).map { |column| table[column].public_send(direction) }
    nodes = nodes.map(&:nulls_last) if sort == "hire_date"
    nodes + [ table[:id].public_send(direction) ]
  end
end
