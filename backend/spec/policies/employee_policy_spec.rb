require "rails_helper"

RSpec.describe "Employee and classification policies" do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:employee) { create(:employee, organization: organization, job_title: create(:job_title, organization: organization)) }
  let(:foreign) { create(:employee) }

  def context_for(system_key)
    user = create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key))
    Pundit::Context.new(user: Authorization::Context.new(user))
  end

  it "grants employee actions and salary access by effective permission and tenant ownership" do
    generalist = context_for("hr_generalist")
    coordinator = context_for("hr_coordinator")

    expect(generalist.policy!(Employee)).to be_index.and be_create.and be_read_compensation
    expect(generalist.policy!(employee)).to be_show.and be_update.and be_update_compensation.and be_destroy
    expect(generalist.policy!(foreign)).not_to be_show
    expect(generalist.policy!(foreign)).not_to be_update_compensation
    expect(generalist.policy_scope!(Employee)).to contain_exactly(employee)

    expect(coordinator.policy!(Employee)).to be_index
    expect(coordinator.policy!(Employee)).not_to be_create
    expect(coordinator.policy!(Employee)).not_to be_read_compensation
    expect(coordinator.policy!(employee)).to be_show.and be_update
    expect(coordinator.policy!(employee)).not_to be_update_compensation
    expect(coordinator.policy!(employee)).not_to be_destroy
  end

  [ Department, JobTitle ].each do |model|
    it "reads #{model.name.pluralize} with classifications.read and writes them with classifications.manage" do
      record = create(model.model_name.singular.to_sym, organization: organization)
      admin = context_for("organization_admin")
      generalist = context_for("hr_generalist")

      expect(admin.policy!(model)).to be_index.and be_create
      expect(admin.policy!(record)).to be_update.and be_destroy
      expect(admin.policy!(create(model.model_name.singular.to_sym))).not_to be_update
      expect(generalist.policy!(model)).to be_index
      expect(generalist.policy!(model)).not_to be_create
      expect(generalist.policy!(record)).not_to be_destroy
      expect(generalist.policy_scope!(model)).to contain_exactly(record)
    end
  end

  it "keeps platform accounts out of tenant employee data" do
    context = Pundit::Context.new(user: Authorization::Context.new(create(:user, :platform)))

    expect(context.policy!(Employee)).not_to be_index
    expect(context.policy_scope!(Employee)).to be_empty
  end
end
