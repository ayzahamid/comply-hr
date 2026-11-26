class Compensation::FormatMoneyService < ApplicationService
  # Rounds half-up once to the currency scale and returns a plain decimal string, or nil for no value.
  def call(amount:, scale:)
    return if amount.nil?

    whole, fraction = BigDecimal(amount.to_s).round(scale, BigDecimal::ROUND_HALF_UP).to_s("F").split(".")
    scale.zero? ? whole : "#{whole}.#{fraction.to_s.ljust(scale, '0')}"
  end
end
