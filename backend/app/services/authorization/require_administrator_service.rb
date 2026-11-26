class Authorization::RequireAdministratorService < ApplicationService
  ADMINISTRATION_KEYS = %w[roles.manage users.manage].freeze

  # Call inside the organization lock used for changes to access and account eligibility.
  def call(organization:)
    candidate = User.where(organization_id: organization.id, account_scope: "organization", status: "active")
      .where.not(verified_at: nil).joins(:role).find_by(roles: { system_key: Role::ADMIN_KEY })
    if candidate
      candidate.organization = organization
      grants = Authorization::ResolvePermissionsService.call(user: candidate)
      return if ADMINISTRATION_KEYS.all? { |key| grants.include?(key) }
    end

    raise Authorization::ChangeError.new("last_administrator", "Keep at least one active administrator who can manage access.")
  end
end
