class Api::V1::PermissionsController < Api::V1::AuthorizedController
  def index
    authorize Role, :index?
    catalog = Authorization::Catalog
    permissions = catalog::DETAILS.map do |key, (group, label, description)|
      { key: key, group: group, label: label, description: description,
        prerequisites: catalog::PREREQUISITES.fetch(key, []), admin_only: catalog::ADMIN_ONLY.include?(key) }
    end
    render json: { data: permissions }
  end
end
