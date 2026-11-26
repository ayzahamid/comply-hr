require "rails_helper"

RSpec.describe "Classifications API", type: :request do
  let(:organization) { create(:organization, status: "active").tap { |record| Roles::ProvisionDefaultsService.call(organization: record) } }
  let(:admin) { member("organization_admin") }

  before { Rails.cache.clear }

  { "departments" => Department, "job_titles" => JobTitle }.each do |path, model|
    context "with /#{path}" do
      let(:factory) { model.model_name.singular.to_sym }

      it "lists every tenant row by name with employee counts and manages names" do
        finance = create(factory, organization: organization, name: "Finance")
        create(factory, organization: organization, name: "Engineering")
        create(factory, name: "Foreign")
        assigned = model == JobTitle ? { job_title: finance } : { department: finance }
        create(:employee, organization: organization, job_title: create(:job_title, organization: organization), **assigned)
        sign_in(admin)

        get "/api/v1/#{path}"
        expect(response).to have_http_status(:ok)
        expect(response.parsed_body.keys).to eq([ "data" ])
        expect(data.map { |row| row.slice("name", "employee_count") }).to start_with(
          { "name" => "Engineering", "employee_count" => 0 }, { "name" => "Finance", "employee_count" => 1 })
        expect(data.pluck("name")).not_to include("Foreign")

        write(:post, "/api/v1/#{path}", name: "  Legal ")
        expect(response).to have_http_status(:created)
        expect(data).to eq("id" => model.find_by!(name: "Legal").id, "name" => "Legal", "employee_count" => 0)

        write(:patch, "/api/v1/#{path}/#{finance.id}", name: "Finance and Legal Ops")
        expect(response).to have_http_status(:ok)
        expect(data).to eq("id" => finance.id, "name" => "Finance and Legal Ops", "employee_count" => 1)
      end

      it "returns name errors for duplicates and rejects unknown fields" do
        create(factory, organization: organization, name: "Finance")
        sign_in(admin)

        write(:post, "/api/v1/#{path}", name: "finance")
        expect(response).to have_http_status(:unprocessable_content)
        expect(response.parsed_body.dig("error", "code")).to eq("validation_failed")
        expect(response.parsed_body.dig("error", "fields").keys).to eq([ "name" ])

        write(:post, "/api/v1/#{path}", name: "Legal", organization_id: create(:organization).id)
        expect(response).to have_http_status(:unprocessable_content)
        expect(model.where(name: "Legal")).to be_empty
      end

      it "deletes unreferenced rows, refuses referenced ones, and hides foreign rows" do
        unused = create(factory, organization: organization)
        used = create(factory, organization: organization)
        assigned = model == JobTitle ? { job_title: used } : { department: used }
        create(:employee, organization: organization, job_title: create(:job_title, organization: organization), **assigned)
        foreign = create(factory)
        sign_in(admin)

        write(:delete, "/api/v1/#{path}/#{used.id}")
        expect(response).to have_http_status(:conflict)
        expect(response.parsed_body.dig("error", "code")).to eq("classification_in_use")

        [ [ :delete, {} ], [ :patch, { name: "Taken" } ] ].each do |method, payload|
          write(method, "/api/v1/#{path}/#{foreign.id}", payload)
          expect(response).to have_http_status(:not_found)
        end
        expect(foreign.reload.name).not_to eq("Taken")

        write(:delete, "/api/v1/#{path}/#{unused.id}")
        expect(response).to have_http_status(:no_content)
        expect(response.body).to be_empty
        expect(model.where(id: [ unused.id, used.id, foreign.id ]).count).to eq(2)
      end

      it "lets classification readers list but not write" do
        record = create(factory, organization: organization, name: "Finance")
        sign_in(member("hr_coordinator"))

        get "/api/v1/#{path}"
        expect(response).to have_http_status(:ok)
        write(:post, "/api/v1/#{path}", name: "Legal")
        expect(response).to have_http_status(:forbidden)
        write(:patch, "/api/v1/#{path}/#{record.id}", name: "Renamed")
        expect(response).to have_http_status(:forbidden)
        write(:delete, "/api/v1/#{path}/#{record.id}")
        expect(response).to have_http_status(:forbidden)
        expect(record.reload.name).to eq("Finance")
      end
    end
  end

  def member(system_key)
    create(:user, organization: organization, role: organization.roles.find_by!(system_key: system_key))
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
