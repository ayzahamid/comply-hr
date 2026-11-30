require "rails_helper"

RSpec.describe "Platform overview and organization members", type: :request do
  let(:reviewer) { create(:user, :platform) }
  let(:organization) { create(:organization, name: "Harbor Works", status: "active") }
  let!(:admin) do
    Roles::ProvisionDefaultsService.call(organization: organization)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: Role::ADMIN_KEY),
      first_name: "Mira", last_name: "Admin")
  end

  before do
    Rails.cache.clear
    create(:user, organization: organization, role: nil, first_name: "Zane", status: "inactive")
    create(:organization, status: "pending")
    create(:organization, status: "suspended")
    title = create(:job_title, organization: organization)
    2.times { |n| create(:employee, organization: organization, job_title: title, employee_code: "EMP-#{n}") }
  end

  it "summarizes organizations by status with member and employee totals" do
    sign_in(reviewer)
    get "/api/v1/platform/overview"
    expect(response).to have_http_status(:ok)
    expect(data).to eq(
      "organizations" => { "total" => 3, "pending" => 1, "active" => 1, "rejected" => 0, "suspended" => 1 },
      "members" => 2, "employees" => 2
    )
  end

  it "adds team and employee counts to organization details and lists members without credentials" do
    sign_in(reviewer)
    get "/api/v1/platform/organizations/#{organization.id}"
    expect(data).to include("team_count" => 2, "employee_count" => 2)

    get "/api/v1/platform/organizations/#{organization.id}/users", params: { per_page: 1 }
    expect(response).to have_http_status(:ok)
    expect(data.sole).to include("first_name" => "Mira", "email_address" => admin.email_address,
      "role" => { "id" => admin.role_id, "name" => "Organization Admin" }, "status" => "active", "verified" => true)
    expect(data.sole.keys).to match_array(%w[id first_name last_name email_address role status verified created_at])
    expect(response.parsed_body.fetch("meta")).to include("total_count" => 2, "total_pages" => 2)
    expect(response.body).not_to include("password", "digest", "salary")
  end

  it "keeps the overview and member listing away from tenant accounts and anonymous callers" do
    get "/api/v1/platform/overview"
    expect(response).to have_http_status(:unauthorized)

    sign_in(admin)
    get "/api/v1/platform/overview"
    expect(response).to have_http_status(:forbidden)
    get "/api/v1/platform/organizations/#{organization.id}/users"
    expect(response).to have_http_status(:forbidden)
  end

  def sign_in(user)
    get "/api/v1/csrf"
    post "/api/v1/session", params: { email_address: user.email_address, password: user.password }, as: :json,
      headers: { "X-CSRF-Token" => data.fetch("csrf_token") }
    expect(response).to have_http_status(:created)
  end

  def data
    response.parsed_body.fetch("data")
  end
end
