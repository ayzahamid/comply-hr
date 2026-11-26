require "rails_helper"

RSpec.describe Classifications::DeleteService, type: :service do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:admin) { create(:user, organization: organization, role: organization.roles.find_by!(system_key: "organization_admin")) }

  [ Department, JobTitle ].each do |model|
    context "with #{model.name.pluralize}" do
      let(:factory) { model.model_name.singular.to_sym }

      it "deletes an unreferenced tenant row" do
        record = create(factory, organization: organization)

        expect(described_class.call(actor: admin, model: model, id: record.id)).to be_destroyed
        expect(model.exists?(record.id)).to be(false)
      end

      it "refuses to delete a row that an employee references" do
        record = create(factory, organization: organization)
        create(:employee, organization: organization, model.model_name.singular.to_sym => record,
          job_title: model == JobTitle ? record : create(:job_title, organization: organization))

        expect { described_class.call(actor: admin, model: model, id: record.id) }
          .to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("classification_in_use") }
        expect(model.exists?(record.id)).to be(true)
      end

      it "treats a foreign row as missing and requires classifications.manage" do
        foreign = create(factory)
        record = create(factory, organization: organization)
        generalist = create(:user, organization: organization, role: organization.roles.find_by!(system_key: "hr_generalist"))

        expect { described_class.call(actor: admin, model: model, id: foreign.id) }.to raise_error(ActiveRecord::RecordNotFound)
        expect { described_class.call(actor: generalist, model: model, id: record.id) }.to raise_error(Pundit::NotAuthorizedError)
        expect(model.where(id: [ foreign.id, record.id ]).count).to eq(2)
      end
    end
  end
end
