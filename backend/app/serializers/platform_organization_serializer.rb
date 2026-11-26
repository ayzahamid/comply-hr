class PlatformOrganizationSerializer
  def self.call(organization, details: false)
    data = {
      id: organization.id,
      name: organization.name,
      industry: organization.industry,
      country_code: organization.country_code,
      country_name: ISO3166::Country.new(organization.country_code)&.common_name || organization.country_code,
      reporting_currency: organization.reporting_currency,
      status: organization.status,
      created_at: organization.created_at,
      status_changed_at: organization.status_changed_at
    }
    return data unless details

    admin = organization.initial_admin
    data.merge(
      approval_ready: organization.status == "pending" && !!Organizations::ApprovalEligibility.ready?(organization),
      initial_admin: admin && { first_name: admin.first_name, last_name: admin.last_name,
                                email_address: admin.email_address, verified: admin.verified_at? },
      lifecycle_reasons: Organizations::LifecycleTransition::REASONS
    )
  end
end
