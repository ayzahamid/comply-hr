require "rails_helper"
require "rake"

RSpec.describe "demo rake tasks" do
  before(:all) { Rails.application.load_tasks if Rake::Task.tasks.empty? }

  def run_task(name, env = {})
    previous = env.keys.index_with { |key| ENV[key] }
    env.each { |key, value| ENV[key] = value }
    Rake::Task[name].reenable
    Rake::Task[name].invoke
  ensure
    previous.each { |key, value| ENV[key] = value }
  end

  it "prepares the demo tenant and reports the input checksums" do
    expect { run_task("demo:seed") }.to output(
      /Created demo organization complyhr-demo.*first_names\.txt sha256=5175b376.*last_names\.txt sha256=c9a4abe8/m
    ).to_stdout
    expect(Organization.find_by!(slug: "complyhr-demo").status).to eq("active")
  end

  it "provisions demo accounts from DEMO_PASSWORD without printing it" do
    expect { run_task("demo:accounts", "DEMO_PASSWORD" => "synthetic-demo-password-01") }
      .to output(a_string_including("created admin@complyhr-demo.example (Organization Admin)")
        .and(satisfy { |text| !text.include?("synthetic-demo-password-01") })).to_stdout
    expect(Organization.find_by!(slug: "complyhr-demo").users.count).to eq(3)
  end

  it "refuses production before writing unless the database is confirmed" do
    allow(Rails).to receive(:env).and_return(ActiveSupport::EnvironmentInquirer.new("production"))

    %w[demo:seed demo:accounts].each do |task|
      expect { run_task(task, "DEMO_SEED_CONFIRM" => nil) }
        .to raise_error(SystemExit).and output(/DEMO_SEED_CONFIRM/).to_stderr
    end
    expect(Organization.exists?(slug: "complyhr-demo")).to be(false)
  end
end
