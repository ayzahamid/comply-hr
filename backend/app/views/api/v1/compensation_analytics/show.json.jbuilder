json.data do
  json.extract! @report, :currency, :employee_count, :minimum, :maximum, :average, :median, :total
  json.distribution @report[:distribution] do |bucket|
    json.extract! bucket, :lower, :upper, :count
  end
  json.by_country @report[:by_country] do |row|
    json.extract! row, :country_code, :country_name, :employee_count, :average
  end
  json.by_job_title @report[:by_job_title] do |row|
    json.job_title do
      json.extract! row[:job_title], :id, :name
    end
    json.extract! row, :employee_count, :average
  end
end
