organization = salary_organization

json.data @employees.records do |employee|
  json.partial! "api/v1/employees/employee", employee: employee, organization: organization
end
json.meta do
  json.partial! "api/v1/shared/pagination", result: @employees
  json.currency organization.reporting_currency if organization
end
