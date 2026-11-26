class Api::V1::AuthorizedController < Api::V1::BaseController
  include SessionAuthentication
  include Pundit::Authorization

  before_action :require_session, prepend: true
  after_action :verify_authorized

  rescue_from Pundit::NotAuthorizedError do
    render_error(:forbidden, "forbidden", "You don’t have permission to do that.")
  end

  rescue_from ActiveRecord::RecordNotFound do
    render_error(:not_found, "not_found", "The requested record could not be found.")
  end

  private

  def require_session
    return if resume_session

    render_error(:unauthorized, "unauthenticated", "Sign in to continue.")
  end

  # Memoizes the actor's effective permissions for every policy check in this request.
  def pundit_user
    @authorization_context ||= Authorization::Context.new(current_user)
  end
end
