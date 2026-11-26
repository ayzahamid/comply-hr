class Api::V1::OrganizationRegistrationsController < Api::V1::BaseController
  include OnboardingAccess

  ORGANIZATION_FIELDS = %w[name industry country_code reporting_currency].freeze
  ADMIN_FIELDS = %w[first_name last_name email_address password password_confirmation].freeze

  rate_limit to: 12, within: 10.minutes, only: :create, with: -> { render_rate_limit(10.minutes) }

  def options
  end

  def create
    registration = body_params.permit(organization: ORGANIZATION_FIELDS, administrator: ADMIN_FIELDS).to_h
    Organizations::RegisterService.call(organization_attributes: registration[:organization],
      admin_attributes: registration[:administrator])
    render "api/v1/shared/submitted", status: :accepted
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Organization) || error.record.is_a?(User)

    fields = error.record.is_a?(Organization) ? ORGANIZATION_FIELDS : ADMIN_FIELDS
    render_validation_errors(error.record, fields: fields)
  end

  def show
    @onboarding_state = Authentication::OnboardingState.for(onboarding_user)
    return render_error(:unauthorized, "unauthenticated", "Sign in to check your registration.") unless @onboarding_state

    render "api/v1/shared/onboarding_state"
  end
end
