catalog = Authorization::Catalog

json.data catalog::DETAILS do |key, (group, label, description)|
  json.key key
  json.group group
  json.label label
  json.description description
  json.prerequisites catalog::PREREQUISITES.fetch(key, [])
  json.admin_only catalog::ADMIN_ONLY.include?(key)
end
