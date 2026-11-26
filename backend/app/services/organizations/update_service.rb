class Organizations::UpdateService < ApplicationService
  FIELDS = %w[name industry country_code reporting_currency].freeze

  def call(actor:, attributes:)
    reject_input! unless attributes.values.all?(String)

    Authorization::AccessChangeService.call(actor: actor, permission: "organization.update") do |organization, delegation|
      organization.assign_attributes(attributes.slice(*FIELDS))
      # The first salary write sets the marker under this same lock, so recorded amounts keep their currency.
      if organization.reporting_currency_changed? && organization.reporting_currency_locked_at?
        raise Authorization::ChangeError.new("currency_locked", "The reporting currency can't change after salaries are recorded.")
      end

      changes = organization.changes.slice(*FIELDS)
      organization.save!
      if changes.any?
        Audit::RecordService.call(action: "organizations.updated", resource: organization, organization: organization,
          actor: delegation.actor, metadata: { before: changes.transform_values(&:first),
                                               after: changes.transform_values(&:last) })
      end
      organization
    end
  end
end
