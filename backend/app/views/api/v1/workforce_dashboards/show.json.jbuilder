json.data do
  json.extract! @overview, :total_employees, :active_employees, :countries, :departments
  json.by_country @overview[:by_country] do |row|
    json.extract! row, :country_code, :country_name, :employee_count
  end
  json.by_department @overview[:by_department] do |row|
    if row[:department]
      json.department do
        json.extract! row[:department], :id, :name
      end
    else
      json.department nil
    end
    json.employee_count row[:employee_count]
  end
  # Present only with employee read access.
  if @overview.key?(:recent_employees)
    json.recent_employees @overview[:recent_employees] do |employee|
      json.extract! employee, :id, :full_name
      json.job_title do
        json.extract! employee[:job_title], :id, :name
      end
      json.extract! employee, :country_name, :created_at
    end
  end
  # Present only with compensation analytics access.
  if @overview.key?(:compensation)
    json.compensation do
      json.extract! @overview[:compensation], :currency, :total, :average
    end
  end
end
