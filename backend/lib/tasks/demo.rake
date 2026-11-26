namespace :demo do
  guard = lambda do
    Demo::EnvironmentGuard.call(environment: Rails.env, confirmation: ENV["DEMO_SEED_CONFIRM"],
      database: ActiveRecord::Base.lease_connection.select_value("SELECT current_database()"))
  end

  # Keeps row writes, names, and password digests out of the Active Record log.
  quietly = lambda do |&block|
    logger = ActiveRecord::Base.logger
    logger.respond_to?(:silence) ? logger.silence(&block) : block.call
  end

  desc "Seed the synthetic ComplyHR Demo tenant with 10,000 employees " \
    "(DEMO_SEED_BATCH_SIZE, default 250; production requires DEMO_SEED_CONFIRM=<database>)"
  task seed: :environment do
    database = guard.call
    batch_size = ENV.fetch("DEMO_SEED_BATCH_SIZE", "250")
    abort "DEMO_SEED_BATCH_SIZE must be a whole number." unless batch_size.match?(/\A\d{1,5}\z/)

    names = Demo::NameInput.load
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    report = quietly.call { Demo::SeedService.call(names: names, batch_size: batch_size.to_i) }
    elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started

    organization = report[:organization]
    puts "#{report[:organization_created] ? 'Created' : 'Reused'} demo organization #{organization.slug} in #{database} (#{Rails.env})."
    puts "Classifications: #{organization.departments.count} departments (#{report[:departments_created]} created), " \
      "#{organization.job_titles.count} job titles (#{report[:job_titles_created]} created)."
    puts "Employees: created #{report[:created]}, reused #{report[:reused]}, total #{report[:total]} " \
      "in #{report[:batches]} batches of #{report[:batch_size]}."
    names.checksums.each { |file_name, checksum| puts "Input #{file_name} sha256=#{checksum}" }
    puts format("Finished in %.2fs.", elapsed)
  rescue Demo::ProvisioningError, Demo::NameInput::InvalidError, ArgumentError => error
    abort error.message
  rescue ActiveRecord::RecordInvalid => error
    abort "Seeding stopped: #{error.record.class.name} #{error.record.errors.attribute_names.join(', ')} invalid. " \
      "Committed batches are kept; rerun to resume."
  end

  desc "Create or refresh the demo tenant accounts (DEMO_PASSWORD outside production, otherwise interactive)"
  task accounts: :environment do
    guard.call
    password = Demo::ResolvePasswordService.call(environment: Rails.env, env: ENV, input: $stdin)
    results = quietly.call do
      organization, = Demo::ProvisionOrganizationService.call
      Demo::ProvisionAccountsService.call(organization: organization, password: password)
    end
    results.each { |account| puts "#{account[:result]} #{account[:email_address]} (#{account[:role]})" }
  rescue Demo::ProvisioningError => error
    abort error.message
  rescue ActiveRecord::RecordInvalid => error
    abort error.record.is_a?(User) ? error.record.errors.full_messages.join(". ") : "Demo account provisioning failed."
  end
end
