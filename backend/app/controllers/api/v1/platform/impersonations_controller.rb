class Api::V1::Platform::ImpersonationsController < Api::V1::AuthorizedController
  # Exit is the one write an impersonated session may make.
  skip_before_action :reject_writes_while_impersonating, only: :destroy
  rate_limit to: 10, within: 15.minutes, name: "account", only: :create, by: -> { current_user.id },
    with: -> { render_rate_limit(15.minutes) }

  def create
    authorize [ :platform, :impersonation ]
    start = body_params.permit(:user_id, :reason_code, :password)
    rotated = Impersonation::StartService.call(session: Current.session, target_id: start[:user_id],
      reason_code: start[:reason_code], password: start[:password], **client_details)
    establish_session(rotated)
    @session = Current.session
    render "api/v1/sessions/show", status: :created
  end

  def destroy
    authorize [ :platform, :impersonation ]
    establish_session(Impersonation::ExitService.call(session: Current.session, **client_details))
    @session = Current.session
    render "api/v1/sessions/show"
  end

  private

  def client_details
    { ip_address: request.remote_ip, user_agent: request.user_agent&.slice(0, 512) }
  end
end
