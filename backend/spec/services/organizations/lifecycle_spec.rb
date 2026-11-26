require "rails_helper"

RSpec.describe "Organization lifecycle services", type: :service do
  include ActiveSupport::Testing::TimeHelpers

  it "approves a pending organization and records when the status changed" do
    organization = create(:organization, :with_initial_admin)

    freeze_time do
      result = Organizations::ApproveService.call(organization_id: organization.id)

      expect(result).to eq(organization)
      expect(organization.reload).to have_attributes(status: "active", status_changed_at: Time.current)
    end
  end

  it "rejects approval of a rejected organization without persisting a change" do
    organization = create(:organization, status: "rejected", status_changed_at: 1.day.ago)
    previous_state = organization.attributes

    expect { Organizations::ApproveService.call(organization_id: organization.id) }
      .to raise_error(Organizations::InvalidTransitionError)
    expect(organization.reload.attributes).to eq(previous_state)
  end

  it "rejects a pending organization" do
    organization = create(:organization)

    freeze_time do
      result = Organizations::RejectService.call(organization_id: organization.id)

      expect(result).to eq(organization)
      expect(organization.reload).to have_attributes(status: "rejected", status_changed_at: Time.current)
    end
  end

  it "does not reject an active organization" do
    organization = create(:organization, status: "active", status_changed_at: 1.day.ago)
    previous_state = organization.attributes

    expect { Organizations::RejectService.call(organization_id: organization.id) }
      .to raise_error(Organizations::InvalidTransitionError)
    expect(organization.reload.attributes).to eq(previous_state)
  end

  it "suspends an active organization" do
    organization = create(:organization, status: "active", status_changed_at: 1.day.ago)

    freeze_time do
      result = Organizations::SuspendService.call(organization_id: organization.id)

      expect(result).to eq(organization)
      expect(organization.reload).to have_attributes(status: "suspended", status_changed_at: Time.current)
    end
  end

  it "reactivates a suspended organization" do
    organization = create(:organization, :with_initial_admin, status: "suspended", status_changed_at: 1.day.ago)

    freeze_time do
      result = Organizations::ReactivateService.call(organization_id: organization.id)

      expect(result).to eq(organization)
      expect(organization.reload).to have_attributes(status: "active", status_changed_at: Time.current)
    end
  end

  {
    ApproveService: %w[active suspended],
    RejectService: %w[rejected suspended],
    SuspendService: %w[pending rejected suspended],
    ReactivateService: %w[pending active rejected]
  }.each do |service_name, invalid_statuses|
    invalid_statuses.each do |status|
      it "rejects #{service_name} from #{status} without persisting a change" do
        organization = create(:organization, status: status, status_changed_at: 1.day.ago)
        previous_state = organization.attributes
        service = Organizations.const_get(service_name)

        expect { service.call(organization_id: organization.id) }
          .to raise_error(Organizations::InvalidTransitionError)
        expect(organization.reload.attributes).to eq(previous_state)
      end
    end
  end
end
