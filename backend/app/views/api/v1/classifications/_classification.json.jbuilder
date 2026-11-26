json.partial! "api/v1/classifications/summary", classification: classification
# The list query counts in SQL. A single created or renamed row counts its own employees.
json.employee_count classification.has_attribute?(:employee_count) ? classification.employee_count : classification.employees.count
