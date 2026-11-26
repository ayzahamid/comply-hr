class Api::V1::RouteNotFoundController < Api::V1::BaseController
  def show
    render_error(:not_found, "not_found", "The requested resource could not be found.")
  end
end
