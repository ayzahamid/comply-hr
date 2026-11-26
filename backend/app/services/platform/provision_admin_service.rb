class Platform::ProvisionAdminService < ApplicationService
  def call(first_name:, last_name:, email_address:, password:, password_confirmation:)
    User.transaction(requires_new: true) do
      user = User.create!(first_name: first_name, last_name: last_name, email_address: email_address,
        password: password, password_confirmation: password_confirmation || "", account_scope: "platform",
        status: "active", verified_at: Time.current)
      Audit::RecordService.call(action: "users.platform_admin_provisioned", resource: user, metadata: { after: "active" })
      user
    end
  end
end
