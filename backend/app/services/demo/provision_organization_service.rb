# Creates or reuses the reserved demo tenant and its default roles. Returns [organization, created].
class Demo::ProvisionOrganizationService < ApplicationService
  def call
    Organization.transaction(requires_new: true) do
      identity = Demo::Catalog::ORGANIZATION
      organization = Organization.lock.find_by(slug: identity[:slug])
      created = organization.nil?
      if created
        organization = Organization.create!(**identity, status: "active", status_changed_at: Time.current)
      else
        verify_identity!(organization)
      end
      Roles::ProvisionDefaultsService.call(organization: organization)
      [ organization, created ]
    end
  end

  private

  def verify_identity!(organization)
    unless organization.status == "active" && organization.reporting_currency == Demo::Catalog::ORGANIZATION[:reporting_currency]
      raise Demo::ProvisioningError, "Organization #{organization.slug} is not an active USD demo tenant. Review it before seeding."
    end
    return unless organization.users.where.not("email_address LIKE ?", "%@#{Demo::Catalog::EMAIL_DOMAIN}").exists?

    raise Demo::ProvisioningError,
      "Organization #{organization.slug} has accounts outside @#{Demo::Catalog::EMAIL_DOMAIN}. Review it before seeding."
  end
end
