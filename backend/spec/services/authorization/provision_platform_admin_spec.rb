require "rails_helper"

RSpec.describe "Platform administrator provisioning" do
  let(:attributes) do
    { first_name: "Mira", last_name: "Khan", email_address: "platform@provision.example.test",
      password: "synthetic-platform-password", password_confirmation: "synthetic-platform-password" }
  end

  it "creates an audited, verified platform account with no tenant membership" do
    admin = Platform::ProvisionAdminService.call(**attributes)
    expect(admin).to be_account_platform
    expect(admin).to be_active
    expect(admin.verified_at).to be_present
    expect(admin.organization).to be_nil
    expect(admin.role).to be_nil
    expect(AuditLog.find_by!(action: "users.platform_admin_provisioned")).to have_attributes(
      resource_id: admin.id, organization_id: nil, metadata: { "after" => "active" }
    )
    expect { Platform::ProvisionAdminService.call(**attributes) }.to raise_error(ActiveRecord::RecordInvalid)
  end

  it "does not overwrite an existing tenant identity or accept invalid credentials" do
    member = create(:user, email_address: attributes[:email_address])
    expect { Platform::ProvisionAdminService.call(**attributes) }.to raise_error(ActiveRecord::RecordInvalid)
    expect(member.reload).to be_account_organization
    expect do
      Platform::ProvisionAdminService.call(**attributes.merge(email_address: "other@example.test", password_confirmation: "wrong"))
    end.to raise_error(ActiveRecord::RecordInvalid)
  end
end
