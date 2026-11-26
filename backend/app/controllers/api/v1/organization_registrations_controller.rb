class Api::V1::OrganizationRegistrationsController < Api::V1::BaseController
  include OnboardingAccess

  ORGANIZATION_FIELDS = %w[name industry country_code reporting_currency].freeze
  ADMIN_FIELDS = %w[first_name last_name email_address password password_confirmation].freeze

  rate_limit to: 12, within: 10.minutes, only: :create, with: -> { render_rate_limit(10.minutes) }

  def options
    countries = Organization::COUNTRY_CODES.map do |code|
      country = ISO3166::Country.new(code)
      { code: code, name: country.common_name || country.iso_short_name }
    end
    render json: { data: { countries: countries.sort_by { |country| country[:name] },
                          currencies: Organization::REPORTING_CURRENCIES,
                          default_currency: Organization.column_defaults.fetch("reporting_currency") } }
  end

  def create
    fields = json_fields!("organization", "administrator")
    organization = validate_section!(fields["organization"], ORGANIZATION_FIELDS)
    admin = validate_section!(fields["administrator"], ADMIN_FIELDS)
    invalid_parameters! unless admin["password_confirmation"].present?

    Organizations::RegisterService.call(organization_attributes: organization.symbolize_keys, admin_attributes: admin.symbolize_keys)
    render json: { data: { status: "submitted" } }, status: :accepted
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Organization) || error.record.is_a?(User)

    allowed = error.record.is_a?(Organization) ? ORGANIZATION_FIELDS : ADMIN_FIELDS
    messages = error.record.errors.to_hash.stringify_keys.slice(*allowed)
    render_error(:unprocessable_content, "validation_failed", "Check the submitted values.", fields: messages)
  end

  def show
    state = Authentication::OnboardingState.for(onboarding_user)
    return render_error(:unauthorized, "unauthenticated", "Sign in to check your registration.") unless state

    render json: { data: state }
  end

  private

  def validate_section!(section, allowed)
    invalid_parameters! unless section.is_a?(Hash) && (section.keys - allowed).empty? && section.values.all?(String)

    section
  end
end
