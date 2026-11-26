class Api::V1::PermissionsController < Api::V1::AuthorizedController
  def index
    authorize Role, :index?
  end
end
