module Organizations::ApprovalEligibility
  def self.ready?(organization)
    admin = organization.initial_admin
    return false unless admin&.active? && admin.verified_at? && admin.role&.protected_admin?

    keys = Authorization::OrganizationGrants.new(admin).keys
    Authorization::RequireAdministratorService::ADMINISTRATION_KEYS.all? { |key| keys.include?(key) }
  end
end
