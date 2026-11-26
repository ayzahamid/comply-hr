json.extract! employee, :id, :employee_code, :first_name, :last_name, :full_name, :work_email, :country_code
json.country_name ISO3166::Country.new(employee.country_code)&.common_name || employee.country_code
json.job_title do
  json.partial! "api/v1/classifications/summary", classification: employee.job_title
end
if employee.department
  json.department do
    json.partial! "api/v1/classifications/summary", classification: employee.department
  end
else
  json.department nil
end
json.extract! employee, :employment_type, :employment_status, :hire_date, :created_at, :updated_at
# organization is present only for callers with compensation.read. Otherwise both keys are absent.
if organization
  json.annual_gross_base_salary organization.format_money(employee.annual_gross_base_salary)
  json.currency organization.reporting_currency
end
