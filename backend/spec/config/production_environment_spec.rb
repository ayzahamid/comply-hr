require "rails_helper"
require "open3"

# Boots the production environment in a child process (no database connection) and inspects the
# resolved configuration for the free-tier deployment: Render web service, Neon, and Resend.
RSpec.describe "Production environment configuration" do
  PROBE = <<~'RUBY'.freeze
    config = Rails.application.config
    databases = ActiveRecord::Base.configurations.configs_for(env_name: "production").to_h do |db|
      [ db.name, db.configuration_hash.slice(:host, :database, :sslmode, :pool, :prepared_statements).transform_values(&:to_s) ]
    end
    queue = ActiveSupport::ConfigurationFile.parse(Rails.root.join("config/queue.yml"))["production"]
    puts "PROBE " + JSON.dump(
      hosts: config.hosts.map(&:to_s), assume_ssl: config.assume_ssl, force_ssl: config.force_ssl,
      mail_host: config.action_mailer.default_url_options[:host],
      smtp: config.action_mailer.smtp_settings.slice(:address, :port, :enable_starttls, :enable_starttls_auto),
      trusted_proxies: config.action_dispatch.trusted_proxies&.map { |proxy| "#{proxy}/#{proxy.prefix}" },
      databases: databases, queue: queue
    )
  RUBY

  # Developer shells export local database settings; the probe must see only the deployment values.
  CLEARED = %w[
    APP_HOST RENDER_EXTERNAL_HOSTNAME DATABASE_URL QUEUE_DATABASE_URL CACHE_DATABASE_URL DATABASE_HOST DATABASE_PORT
    DATABASE_USERNAME DATABASE_PASSWORD DATABASE_NAME QUEUE_DATABASE_NAME CACHE_DATABASE_NAME DATABASE_POOL
    SMTP_ADDRESS SMTP_PORT SMTP_USERNAME SMTP_PASSWORD TRUSTED_PROXIES RAILS_MAX_THREADS TEST_DATABASE_NAME
    DEVELOPMENT_DATABASE_NAME DEVELOPMENT_QUEUE_DATABASE_NAME
  ].freeze

  def boot_production(env)
    environment = CLEARED.to_h { |key| [ key, nil ] }.merge(
      "RAILS_ENV" => "production", "SECRET_KEY_BASE" => "0" * 128, "RAILS_LOG_LEVEL" => "fatal"
    ).merge(env)
    output, status = Open3.capture2e(environment, "bin/rails", "runner", PROBE, chdir: Rails.root.to_s)
    probe = output.lines.find { |line| line.start_with?("PROBE ") }
    [ status, probe && JSON.parse(probe.delete_prefix("PROBE ")), output ]
  end

  it "uses the Neon URLs, Resend STARTTLS port 2587, and conservative queue settings" do
    neon = "postgresql://owner:secret@ep-example.eu-central-1.aws.neon.tech"
    status, config, output = boot_production(
      "APP_HOST" => "complyhr.example.test",
      "DATABASE_URL" => "#{neon}/complyhr?sslmode=require",
      "QUEUE_DATABASE_URL" => "#{neon}/complyhr_queue?sslmode=require",
      "CACHE_DATABASE_URL" => "#{neon}/complyhr_cache?sslmode=require",
      "TRUSTED_PROXIES" => "203.0.113.0/24, 198.51.100.7"
    )

    expect(status).to be_success, output
    expect(config).to include("hosts" => [ "complyhr.example.test" ], "assume_ssl" => true, "force_ssl" => true,
      "mail_host" => "complyhr.example.test")
    expect(config["smtp"]).to eq("address" => "smtp.resend.com", "port" => 2587, "enable_starttls" => true)
    expect(config["trusted_proxies"]).to include("203.0.113.0/24", "198.51.100.7/32", "127.0.0.0/8", "10.0.0.0/8")
    expect(config["databases"]).to eq(
      "primary" => { "host" => "ep-example.eu-central-1.aws.neon.tech", "database" => "complyhr", "sslmode" => "require", "pool" => "10" },
      "queue" => { "host" => "ep-example.eu-central-1.aws.neon.tech", "database" => "complyhr_queue", "sslmode" => "require", "pool" => "10" },
      "cache" => { "host" => "ep-example.eu-central-1.aws.neon.tech", "database" => "complyhr_cache", "sslmode" => "require", "pool" => "10" }
    )
    expect(config["queue"]).to eq(
      "dispatchers" => [ { "polling_interval" => 5, "batch_size" => 100 } ],
      "workers" => [ { "queues" => "*", "threads" => 1, "processes" => 1, "polling_interval" => 5 } ]
    )
  end

  it "falls back to the Render hostname and refuses to boot without any public hostname" do
    status, config, output = boot_production("RENDER_EXTERNAL_HOSTNAME" => "complyhr.onrender.com")
    expect(status).to be_success, output
    expect(config["hosts"]).to eq([ "complyhr.onrender.com" ])
    expect(config["mail_host"]).to eq("complyhr.onrender.com")

    status, _config, output = boot_production({})
    expect(status).not_to be_success
    expect(output).to include("Set APP_HOST to the public hostname")
  end
end
