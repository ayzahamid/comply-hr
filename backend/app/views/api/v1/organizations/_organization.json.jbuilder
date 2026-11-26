json.extract! organization, :id, :name, :industry, :country_code
json.country_name ISO3166::Country.new(organization.country_code)&.common_name || organization.country_code
json.extract! organization, :reporting_currency, :status, :created_at, :status_changed_at
