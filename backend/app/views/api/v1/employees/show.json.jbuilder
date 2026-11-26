json.data do
  json.partial! "api/v1/employees/employee", employee: @employee, organization: salary_organization
end
