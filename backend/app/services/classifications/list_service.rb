class Classifications::ListService < ApplicationService
  # Every row for the tenant scope, without pagination, counted in one grouped query.
  def call(scope:)
    table = scope.model.quoted_table_name
    scope.left_joins(:employees).group(scope.model.arel_table[:id])
      .select("#{table}.*", "COUNT(employees.id) AS employee_count")
      .order(:name, :id).to_a
  end
end
