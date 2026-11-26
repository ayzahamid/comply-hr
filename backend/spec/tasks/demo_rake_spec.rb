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

  def capture_sql_log
    original = ActiveRecord::Base.logger
    log = StringIO.new
    ActiveRecord::Base.logger = ActiveSupport::Logger.new(log)
    yield
    log.string
  ensure
    ActiveRecord::Base.logger = original
  end

  it "seeds in the requested batch size and reports counts and input checksums without logging row writes" do
    allow(Demo::SeedService).to receive(:call).and_wrap_original { |original, **options| original.call(**options, count: 12) }

    log = capture_sql_log do
      expect { run_task("demo:seed", "DEMO_SEED_BATCH_SIZE" => "5") }.to output(a_string_matching(
        /Created demo organization complyhr-demo.*Classifications: 10 departments \(10 created\), 19 job titles \(19 created\).*Employees: created 12, reused 0, total 12 in 3 batches of 5.*first_names\.txt sha256=5175b376.*last_names\.txt sha256=c9a4abe8.*Finished in/m
      )).to_stdout
    end

    expect(log).not_to include('INSERT INTO "employees"')
    expect(Organization.find_by!(slug: "complyhr-demo").employees.count).to eq(12)
    expect { run_task("demo:seed", "DEMO_SEED_BATCH_SIZE" => "many") }
      .to raise_error(SystemExit).and output(/DEMO_SEED_BATCH_SIZE must be a whole number/).to_stderr
  end

  it "provisions demo accounts from DEMO_PASSWORD without printing it" do
    log = capture_sql_log do
      expect { run_task("demo:accounts", "DEMO_PASSWORD" => "synthetic-demo-password-01") }
        .to output(a_string_including("created admin@complyhr-demo.example (Organization Admin)")
          .and(satisfy { |text| !text.include?("synthetic-demo-password-01") })).to_stdout
    end
    expect(log).not_to include('INSERT INTO "users"')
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
