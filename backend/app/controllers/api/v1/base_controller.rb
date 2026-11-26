class Api::V1::BaseController < ApplicationController
  wrap_parameters false
  before_action :prevent_caching, prepend: true

  rescue_from ActiveRecord::RecordInvalid do |error|
    if error.record.is_a?(AuditLog)
      render_error(:service_unavailable, "service_unavailable", "The change could not be saved. Try again.")
    else
      render_error(:unprocessable_content, "validation_failed", "Check the submitted values.")
    end
  end

  rescue_from Authorization::ChangeError do |error|
    status = %w[validation_failed email_unavailable].include?(error.code) ? :unprocessable_content : :conflict
    render_error(status, error.code, error.message)
  end

  rescue_from ActionController::InvalidAuthenticityToken do
    render_error(:forbidden, "csrf_invalid", "Refresh the page and try again.")
  end

  rescue_from ActionDispatch::Http::Parameters::ParseError do
    render_error(:bad_request, "invalid_request", "The request is not valid JSON.")
  end

  private

  def prevent_caching
    response.headers["Cache-Control"] = "no-store"
    Current.request_id = request.request_id
  end

  # Free-text search terms reach SQL debug logs, so keep searched requests at INFO.
  def protect_search_logs(&action)
    Rails.logger.silence(Logger::INFO, &action)
  end

  def json_fields!(*fields)
    attributes = request.request_parameters
    invalid_parameters! unless (attributes.keys - fields).empty?

    attributes.slice(*fields)
  end

  def invalid_parameters!
    raise Authorization::ChangeError.new("validation_failed", "Check the submitted values.")
  end

  def pagination
    page = Integer(params.fetch(:page, "1").to_s, 10, exception: false)
    per_page = Integer(params.fetch(:per_page, "25").to_s, 10, exception: false)
    invalid_parameters! unless page&.between?(1, 2_147_483_647) && per_page&.between?(1, 100)

    [ page, per_page ]
  end

  def render_error(status, code, message, fields: nil)
    prevent_caching
    error = { code: code, message: message, request_id: request.request_id }
    error[:fields] = fields if fields.present?
    render json: { error: error }, status: status
  end

  def render_rate_limit(wait = 3.minutes)
    response.headers["Retry-After"] = wait.to_i.to_s
    render_error(:too_many_requests, "rate_limited", "Too many requests. Wait a few minutes and try again.")
  end

  def account_rate_key
    Digest::SHA256.hexdigest(User.normalize_value_for(:email_address, params[:email_address].to_s))
  end
end
