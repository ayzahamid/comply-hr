json.data @organizations.records, partial: "api/v1/organizations/organization", as: :organization
json.meta do
  json.partial! "api/v1/shared/pagination", result: @organizations
end
