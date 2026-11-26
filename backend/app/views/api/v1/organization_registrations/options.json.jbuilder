countries = Organization::COUNTRY_CODES.map do |code|
  country = ISO3166::Country.new(code)
  { code: code, name: country.common_name || country.iso_short_name }
end

json.data do
  json.countries countries.sort_by { |country| country[:name] }
  json.currencies Organization::REPORTING_CURRENCIES
  json.default_currency Organization.column_defaults.fetch("reporting_currency")
end
