class Api::V1::AuthorizedController < ApplicationController
  include SessionAuthentication
  include Pundit::Authorization

  wrap_parameters false
  before_action :require_session, prepend: true
  before_action :prevent_caching, prepend: true
  after_action :verify_authorized

  rescue_from Pundit::NotAuthorizedError do
    render_error(:forbidden, "forbidden", "You don’t have permission to do that.")
  end

  rescue_from ActiveRecord::RecordNotFound do
    render_error(:not_found, "not_found", "The requested record could not be found.")
  end

  rescue_from ActiveRecord::RecordInvalid do
    render_error(:unprocessable_content, "validation_failed", "Check the submitted values.")
  end

  rescue_from Authorization::ChangeError do |error|
    status = error.code == "validation_failed" ? :unprocessable_content : :conflict
    render_error(status, error.code, error.message)
  end

  rescue_from ActionController::InvalidAuthenticityToken do
    render_error(:forbidden, "csrf_invalid", "Refresh the page and try again.")
  end

  rescue_from ActionDispatch::Http::Parameters::ParseError do
    render_error(:bad_request, "invalid_request", "The request is not valid JSON.")
  end

  private

  def require_session
    return if resume_session

    render_error(:unauthorized, "unauthenticated", "Sign in to continue.")
  end

  def prevent_caching
    response.headers["Cache-Control"] = "no-store"
  end

  def pundit_user
    @authorization_context ||= Authorization::Context.new(Current.user)
  end

  def json_fields!(*fields)
    attributes = request.request_parameters
    invalid_parameters! unless (attributes.keys - fields).empty?

    attributes.slice(*fields)
  end

  def invalid_parameters!
    raise Authorization::ChangeError.new("validation_failed", "Check the submitted values.")
  end

  def render_error(status, code, message)
    render json: { error: { code: code, message: message, request_id: request.request_id } }, status: status
  end
end
