require "rails_helper"

RSpec.describe "Organization settings", type: :request do
  let(:organization) do
    create(:organization, name: "Harbor Works", country_code: "PK", status: "active")
      .tap { |record| Roles::ProvisionDefaultsService.call(organization: record) }
  end
  let!(:admin) do
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: Role::ADMIN_KEY))
  end

  before { Rails.cache.clear }

  it "shows and updates the organization's own settings with a stable slug and an audited change set" do
    slug = organization.slug
    sign_in(admin)
    get "/api/v1/organization"
    expect(response).to have_http_status(:ok)
    expect(data).to include("name" => "Harbor Works", "industry" => "Technology", "country_code" => "PK",
      "country_name" => "Pakistan", "reporting_currency" => "USD", "status" => "active")

    write(:patch, "/api/v1/organization", name: " Harbor Group ", industry: "Technology", country_code: "gb",
      reporting_currency: "GBP")
    expect(response).to have_http_status(:ok)
    expect(data).to include("name" => "Harbor Group", "country_code" => "GB", "reporting_currency" => "GBP")
    expect(organization.reload.slug).to eq(slug)
    expect(AuditLog.for_organization(organization).sole).to have_attributes(action: "organizations.updated",
      actor_id: admin.id, metadata: {
        "before" => { "name" => "Harbor Works", "country_code" => "PK", "reporting_currency" => "USD" },
        "after" => { "name" => "Harbor Group", "country_code" => "GB", "reporting_currency" => "GBP" }
      })

    write(:patch, "/api/v1/organization", name: "Harbor Group")
    expect(response).to have_http_status(:ok)
    expect(AuditLog.for_organization(organization).count).to eq(1)
  end

  it "rejects lifecycle and invalid fields and leaves the organization unchanged" do
    sign_in(admin)
    [ { status: "suspended" }, { slug: "other" }, { name: 7 } ].each do |payload|
      write(:patch, "/api/v1/organization", payload)
      expect(response).to have_http_status(:unprocessable_content)
    end
    write(:patch, "/api/v1/organization", country_code: "ZZ", reporting_currency: "CAD", name: "")
    expect(response).to have_http_status(:unprocessable_content)
    expect(response.parsed_body.dig("error", "fields").keys).to match_array(%w[name country_code reporting_currency])
    expect(organization.reload).to have_attributes(name: "Harbor Works", status: "active", country_code: "PK")
  end

  it "denies settings without organization permissions and keeps platform accounts out" do
    coordinator = create(:user, organization: organization, role: organization.roles.find_by!(system_key: "hr_coordinator"))
    sign_in(coordinator)
    get "/api/v1/organization"
    expect(response).to have_http_status(:forbidden)
    write(:patch, "/api/v1/organization", name: "Taken over")
    expect(response).to have_http_status(:forbidden)

    sign_in(create(:user, :platform))
    get "/api/v1/organization"
    expect(response).to have_http_status(:forbidden)
    expect(organization.reload.name).to eq("Harbor Works")
  end

  it "keeps the reporting currency once salaries are recorded, even with no employees left" do
    organization.update!(reporting_currency_locked_at: Time.current)
    sign_in(admin)

    write(:patch, "/api/v1/organization", name: "Harbor Group", reporting_currency: "EUR")
    expect(response).to have_http_status(:conflict)
    expect(response.parsed_body.fetch("error")).to include("code" => "currency_locked",
      "message" => "The reporting currency can't change after salaries are recorded.")
    expect(organization.reload).to have_attributes(name: "Harbor Works", reporting_currency: "USD")

    write(:patch, "/api/v1/organization", name: "Harbor Group", reporting_currency: " usd ")
    expect(response).to have_http_status(:ok)
    expect(organization.reload).to have_attributes(name: "Harbor Group", reporting_currency: "USD")
    expect(AuditLog.for_organization(organization).sole.metadata).to eq(
      "before" => { "name" => "Harbor Works" }, "after" => { "name" => "Harbor Group" })
  end

  it "rolls back the change when the audit event cannot be persisted" do
    sign_in(admin)
    allow(AuditLog).to receive(:create!).and_raise(ActiveRecord::RecordInvalid.new(AuditLog.new))
    write(:patch, "/api/v1/organization", name: "Rolled Back")
    expect(response).to have_http_status(:service_unavailable)
    expect(organization.reload.name).to eq("Harbor Works")
  end

  def sign_in(user)
    write(:post, "/api/v1/session", email_address: user.email_address, password: user.password)
    expect(response).to have_http_status(:created)
  end

  def write(method, url, payload = {})
    get "/api/v1/csrf"
    public_send(method, url, params: payload, as: :json, headers: { "X-CSRF-Token" => data.fetch("csrf_token") })
  end

  def data
    response.parsed_body.fetch("data")
  end
end
