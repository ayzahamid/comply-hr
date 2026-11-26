require "rails_helper"

[ Department, JobTitle ].each do |model|
  RSpec.describe model, type: :model do
    let(:factory) { model.model_name.singular.to_sym }
    let(:organization) { create(:organization, status: "active") }

    it "stores a trimmed name owned by its organization" do
      record = create(factory, organization: organization, name: "  People Operations ")

      expect(record.reload).to have_attributes(name: "People Operations", organization_id: organization.id)
      expect(organization.public_send(model.table_name)).to contain_exactly(record)
    end

    it "requires a name of 1 to 100 characters" do
      [ nil, " \t ", "a" * 101 ].each do |name|
        record = build(factory, organization: organization, name: name)

        expect(record).not_to be_valid
        expect(record.errors[:name]).to be_present
      end
      expect(build(factory, organization: organization, name: "a" * 100)).to be_valid
    end

    it "keeps names unique per tenant without regard to case" do
      create(factory, organization: organization, name: "Engineering")
      duplicate = build(factory, organization: organization, name: " engineering ")

      expect(duplicate).not_to be_valid
      expect(duplicate.errors[:name]).to be_present
      expect(build(factory, organization: create(:organization), name: "Engineering")).to be_valid
    end

    describe "database integrity" do
      it "rejects a case-insensitive duplicate, a missing name, and a missing tenant without model validation" do
        create(factory, organization: organization, name: "Engineering")

        expect { write_row(organization_id: organization.id, name: "ENGINEERING") }
          .to raise_error(ActiveRecord::RecordNotUnique)
        expect { write_row(organization_id: nil, name: "Finance") }.to raise_error(ActiveRecord::NotNullViolation)
        expect { write_row(organization_id: organization.id, name: nil) }.to raise_error(ActiveRecord::NotNullViolation)
      end

      def write_row(values)
        described_class.transaction(requires_new: true) do
          described_class.insert!(values.merge(created_at: Time.current, updated_at: Time.current))
        end
      end
    end
  end
end
