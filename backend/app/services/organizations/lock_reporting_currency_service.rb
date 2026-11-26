class Organizations::LockReportingCurrencyService < ApplicationService
  # Call inside the organization lock with every salary write. The first write sets the marker once.
  def call(organization:)
    organization.update!(reporting_currency_locked_at: Time.current) unless organization.reporting_currency_locked_at?
  end
end
