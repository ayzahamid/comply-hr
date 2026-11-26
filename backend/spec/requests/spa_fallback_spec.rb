require "rails_helper"

RSpec.describe "Single-page application fallback", type: :request do
  let(:html_headers) { { "Accept" => "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8" } }

  around do |example|
    Dir.mktmpdir do |directory|
      index = Pathname(directory).join("index.html")
      index.write(%(<!doctype html><html><body><div id="root"></div></body></html>))
      original = Rails.configuration.x.spa_index_path
      Rails.configuration.x.spa_index_path = index
      example.run
    ensure
      Rails.configuration.x.spa_index_path = original
    end
  end

  it "serves the React entry point for client routes and the root without long-lived caching" do
    [ "/", "/employees/42", "/settings/organization" ].each do |path|
      get path, headers: html_headers

      expect(response).to have_http_status(:ok)
      expect(response.media_type).to eq("text/html")
      expect(response.body).to include(%(<div id="root"></div>))
      expect(response.headers["Cache-Control"]).to include("no-cache")
    end
  end

  it "returns the JSON error envelope for unknown API paths, even for HTML requests" do
    [ html_headers, { "Accept" => "application/json" } ].each do |headers|
      get "/api/v1/does-not-exist", headers: headers

      expect(response).to have_http_status(:not_found)
      expect(response.media_type).to eq("application/json")
      expect(response.parsed_body.dig("error", "code")).to eq("not_found")
      expect(response.headers["Cache-Control"]).to include("no-store")
    end
  end

  it "keeps the health check and existing API routes ahead of the fallback" do
    get "/up", headers: html_headers
    expect(response).to have_http_status(:ok)
    expect(response.body).not_to include(%(<div id="root"></div>))

    get "/api/v1/csrf", headers: { "Accept" => "application/json" }
    expect(response).to have_http_status(:ok)
    expect(response.parsed_body.dig("data", "csrf_token")).to be_present
  end

  it "does not answer non-HTML requests or missing assets with the entry point" do
    get "/employees", headers: { "Accept" => "application/json" }
    expect(response).to have_http_status(:not_found)

    get "/assets/missing-chunk.js", headers: html_headers
    expect(response).to have_http_status(:not_found)
    expect(response.body).not_to include(%(<div id="root"></div>))
  end

  it "returns 404 when the frontend build is absent" do
    Rails.configuration.x.spa_index_path = Rails.root.join("tmp/missing-spa/index.html")

    get "/employees", headers: html_headers

    expect(response).to have_http_status(:not_found)
  end
end
