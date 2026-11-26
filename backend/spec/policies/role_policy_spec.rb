require "rails_helper"

RSpec.describe "Tenant policies" do
  let(:organization) { create(:organization, status: "active") }

  before { Roles::ProvisionDefaultsService.call(organization: organization) }

  it "authorizes by effective permission and scopes records to the current tenant" do
    role = organization.roles.create!(name: "Role reviewer")
    role.permissions << Permission.find_by!(key: "roles.read")
    user = create(:user, organization: organization, role: role)
    foreign = create(:organization).roles.create!(name: "Other role")
    context = Pundit::Context.new(user: Authorization::Context.new(user))

    expect(context.policy!(role)).to be_show
    expect(context.policy!(role)).not_to be_update
    expect(context.policy!(foreign)).not_to be_show
    expect(context.policy_scope!(Role)).to include(role)
    expect(context.policy_scope!(Role)).not_to include(foreign)
    expect(context.policy_scope!(User)).to contain_exactly(user)
  end

  it "does not bypass tenant policies or scopes for platform accounts" do
    context = Pundit::Context.new(user: Authorization::Context.new(create(:user, :platform)))

    expect(context.policy!(Role)).not_to be_index
    expect(context.policy_scope!(Role)).to be_empty
    expect(context.policy_scope!(User)).to be_empty
  end

  it "resolves permissions only once for repeated checks in a request" do
    user = create(:user, organization: organization, role: organization.roles.find_by!(system_key: Role::ADMIN_KEY))
    context = Pundit::Context.new(user: Authorization::Context.new(user))
    expect(Authorization::ResolvePermissionsService).to receive(:call).once.with(user: user).and_call_original

    expect(context.policy!(Role)).to be_index
    expect(context.policy!(user)).to be_update_role
    expect(context.policy!(user)).to be_show_permissions
  end
end
