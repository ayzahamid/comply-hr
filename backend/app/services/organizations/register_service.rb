class Organizations::RegisterService < ApplicationService
  MAX_SLUG_ATTEMPTS = 3

  def call(organization_attributes:, admin_attributes:)
    reject_input! unless text_fields?(organization_attributes) && text_fields?(admin_attributes)
    reject_input! if admin_attributes[:password_confirmation].blank?

    attempts = 0
    begin
      attempts += 1
      Organization.transaction(requires_new: true) do
        organization = Organization.create!(organization_attributes.merge(status: "pending"))
        Roles::ProvisionDefaultsService.call(organization: organization)
        role = organization.roles.find_by!(system_key: Role::ADMIN_KEY)
        admin = organization.users.create!(admin_attributes.merge(role: role, status: "pending_verification",
          verified_at: nil, account_scope: "organization"))
        organization.update!(initial_admin: admin)
        Audit::RecordService.call(action: "organizations.registered", resource: organization,
          organization: organization, actor: admin, metadata: { after: "pending" })
        ActiveRecord.after_all_transactions_commit do
          OnboardingMailer.with(user_id: admin.id).verification.deliver_later
        end
        organization
      end
    rescue ActiveRecord::RecordNotUnique => error
      constraint = error.cause&.result&.error_field(PG::Result::PG_DIAG_CONSTRAINT_NAME)
      return nil if constraint == "index_users_on_email_address"
      retry if constraint == "index_organizations_on_slug" && attempts < MAX_SLUG_ATTEMPTS
      raise
    rescue ActiveRecord::RecordInvalid => error
      errors = error.record.errors
      if error.record.is_a?(User) && errors.delete(:email_address, :taken) && errors.empty?
        return nil
      end
      retry if error.record.is_a?(Organization) && errors.of_kind?(:slug, :taken) && attempts < MAX_SLUG_ATTEMPTS
      raise
    end
  end

  private

  def text_fields?(attributes)
    attributes.is_a?(Hash) && attributes.values.all?(String)
  end
end
