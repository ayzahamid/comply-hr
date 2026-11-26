class Api::V1::PermissionsController < Api::V1::AuthorizedController
  def index
    authorize Role, :index?
    catalog = Authorization::Catalog
    permissions = catalog::ORGANIZATION_KEYS.sort.map do |key|
      { key: key, prerequisites: catalog::PREREQUISITES.fetch(key, []), admin_only: catalog::ADMIN_ONLY.include?(key) }
    end
    render json: { data: permissions }
  end
end
