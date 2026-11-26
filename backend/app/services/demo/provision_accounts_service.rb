# Creates or refreshes one verified demo account per default role in the demo tenant.
# A rerun restores each account's role and status, sets the new password, and revokes its sessions.
class Demo::ProvisionAccountsService < ApplicationService
  ACCOUNTS = {
    Role::ADMIN_KEY => [ "admin", "Demo", "Administrator" ],
    "hr_generalist" => [ "generalist", "Demo", "Generalist" ],
    "hr_coordinator" => [ "coordinator", "Demo", "Coordinator" ]
  }.freeze

  def call(organization:, password:)
    organization.with_lock(requires_new: true) do
      results = ACCOUNTS.map do |system_key, (mailbox, first_name, last_name)|
        provision(organization, organization.roles.find_by!(system_key: system_key),
          "#{mailbox}@#{Demo::Catalog::EMAIL_DOMAIN}", first_name, last_name, password)
      end
      unless organization.initial_admin_id
        organization.update!(initial_admin: organization.users.find_by!(email_address: results.first[:email_address]))
      end
      Authorization::RequireAdministratorService.call(organization: organization)
      results
    end
  end

  private

  def provision(organization, role, email_address, first_name, last_name, password)
    user = User.lock.find_or_initialize_by(email_address: email_address)
    if user.persisted? && (user.organization_id != organization.id || !user.account_organization?)
      raise Demo::ProvisioningError, "#{email_address} belongs to another account. Review it before provisioning."
    end

    created = user.new_record?
    if created
      user.assign_attributes(first_name: first_name, last_name: last_name, organization: organization,
        account_scope: "organization")
    end
    user.update!(role: role, status: "active", verified_at: user.verified_at || Time.current,
      password: password, password_confirmation: password)
    Authentication::RevokeSessionsService.call(scope: user.sessions) unless created
    Audit::RecordService.call(action: "users.demo_provisioned", resource: user, organization: organization,
      metadata: { role_id: role.id, after: "active" })
    { email_address: email_address, role: role.name, result: created ? :created : :updated }
  end
end
