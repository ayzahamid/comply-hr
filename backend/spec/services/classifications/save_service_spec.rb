require "rails_helper"

RSpec.describe Classifications::SaveService, type: :service do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:admin) { member("organization_admin") }

  def member(system_key, tenant = organization)
    create(:user, organization: tenant, role: tenant.roles.find_by!(system_key: system_key))
  end

  [ Department, JobTitle ].each do |model|
    context "with #{model.name.pluralize}" do
      it "creates and renames a tenant row for a member who can manage classifications" do
        record = described_class.call(actor: admin, model: model, name: " Finance ")

        expect(record.reload).to have_attributes(name: "Finance", organization_id: organization.id)
        renamed = described_class.call(actor: admin, model: model, id: record.id, name: "Finance and Legal")
        expect(renamed.reload.name).to eq("Finance and Legal")
      end

      it "rejects a duplicate name with a name error and leaves the existing row unchanged" do
        create(model.model_name.singular.to_sym, organization: organization, name: "Finance")
        other = create(model.model_name.singular.to_sym, organization: organization, name: "Legal")

        expect { described_class.call(actor: admin, model: model, name: "FINANCE") }
          .to raise_error(ActiveRecord::RecordInvalid) { |error| expect(error.record.errors[:name]).to be_present }
        expect { described_class.call(actor: admin, model: model, id: other.id, name: "finance") }
          .to raise_error(ActiveRecord::RecordInvalid)
        expect(other.reload.name).to eq("Legal")
      end

      it "reports a duplicate that wins a race as a name error" do
        create(model.model_name.singular.to_sym, organization: organization, name: "Finance")
        allow_any_instance_of(model).to receive(:valid?).and_return(true)

        expect { described_class.call(actor: admin, model: model, name: "finance") }
          .to raise_error(ActiveRecord::RecordInvalid) { |error| expect(error.record.errors[:name]).to be_present }
        expect(model.where(organization: organization).count).to eq(1)
      end

      it "treats a foreign row as missing" do
        foreign = create(model.model_name.singular.to_sym, name: "Foreign")

        expect { described_class.call(actor: admin, model: model, id: foreign.id, name: "Taken") }
          .to raise_error(ActiveRecord::RecordNotFound)
        expect(foreign.reload.name).to eq("Foreign")
      end

      it "requires the effective classifications.manage permission" do
        coordinator = member("hr_coordinator")
        generalist = member("hr_generalist")

        expect { described_class.call(actor: coordinator, model: model, name: "Finance") }
          .to raise_error(Pundit::NotAuthorizedError)
        generalist.permission_overrides.create!(permission: Permission.find_by!(key: "classifications.manage"), effect: "allow")
        expect(described_class.call(actor: generalist, model: model, name: "Finance")).to be_persisted
        generalist.permission_overrides.create!(permission: Permission.find_by!(key: "classifications.read"), effect: "deny")
        expect { described_class.call(actor: generalist, model: model, name: "Legal") }
          .to raise_error(Pundit::NotAuthorizedError)
        expect(model.where(organization: organization).pluck(:name)).to eq([ "Finance" ])
      end
    end
  end

  it "accepts only the classification models" do
    expect { described_class.call(actor: admin, model: Role, name: "Finance") }.to raise_error(ArgumentError)
  end
end
