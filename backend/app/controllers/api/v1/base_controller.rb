class Api::V1::BaseController < ApplicationController
  include SessionAuthentication

  wrap_parameters false
  before_action :prevent_caching, prepend: true
  before_action :use_json_format
  before_action :reject_writes_while_impersonating

  rescue_from ActiveRecord::RecordInvalid do |error|
    if error.record.is_a?(AuditLog)
      render_error(:service_unavailable, "service_unavailable", "The change could not be saved. Try again.")
    else
      render_error(:unprocessable_content, "validation_failed", "Check the submitted values.")
    end
  end

  rescue_from Authorization::ChangeError do |error|
    unprocessable = %w[validation_failed email_unavailable reauthentication_failed].include?(error.code)
    status = unprocessable ? :unprocessable_content : :conflict
    render_error(status, error.code, error.message)
  end

  rescue_from ActionController::UnpermittedParameters, ActionController::ParameterMissing do
    render_error(:unprocessable_content, "validation_failed", "Check the submitted values.")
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

  # Responses are JSON views whatever the Accept header or path extension asks for.
  def use_json_format
    request.format = :json
  end

  # Impersonation is read-only on every API route. Only leaving it (exit or sign out) skips this check.
  def reject_writes_while_impersonating
    return if request.get? || request.head?
    return unless signed_session_id && resume_session&.impersonating?

    render_error(:forbidden, "impersonation_read_only", "Viewing as another user is read-only.")
  end

  # Write contracts cover the JSON body only, so route and query parameters never count as submitted fields.
  def body_params
    ActionController::Parameters.new(request.request_parameters)
  end

  # Lists ignore query parameters they do not support, but permit still rejects array and object values.
  def query_params(*keys)
    params.slice(*keys).permit(*keys)
  end

  # Free-text search terms reach SQL debug logs, so keep searched requests at INFO.
  def protect_search_logs(&action)
    Rails.logger.silence(Logger::INFO, &action)
  end

  def render_error(status, code, message, fields: nil)
    prevent_caching
    error = { code: code, message: message, request_id: request.request_id }
    error[:fields] = fields if fields.present?
    render json: { error: error }, status: status
  end

  def render_validation_errors(record, fields:, message: "Check the submitted values.")
    messages = record.errors.to_hash.stringify_keys.slice(*fields)
    render_error(:unprocessable_content, "validation_failed", message, fields: messages)
  end

  def render_rate_limit(wait = 3.minutes)
    response.headers["Retry-After"] = wait.to_i.to_s
    render_error(:too_many_requests, "rate_limited", "Too many requests. Wait a few minutes and try again.")
  end

  def account_rate_key
    Digest::SHA256.hexdigest(User.normalize_value_for(:email_address, params[:email_address].to_s))
  end
end
