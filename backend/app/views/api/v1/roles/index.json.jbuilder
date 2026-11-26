json.data @roles.records, partial: "api/v1/roles/role", as: :role
json.meta do
  json.partial! "api/v1/shared/pagination", result: @roles
end
