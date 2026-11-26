namespace :demo do
  guard = lambda do
    Demo::EnvironmentGuard.call(environment: Rails.env, confirmation: ENV["DEMO_SEED_CONFIRM"],
      database: ActiveRecord::Base.lease_connection.select_value("SELECT current_database()"))
  end

  desc "Create or reuse the synthetic ComplyHR Demo tenant (production requires DEMO_SEED_CONFIRM=<database>)"
  task seed: :environment do
    database = guard.call
    names = Demo::NameInput.load
    started = Process.clock_gettime(Process::CLOCK_MONOTONIC)
    organization, created = Demo::ProvisionOrganizationService.call
    elapsed = Process.clock_gettime(Process::CLOCK_MONOTONIC) - started

    puts "#{created ? 'Created' : 'Reused'} demo organization #{organization.slug} in #{database} (#{Rails.env})."
    names.checksums.each { |file_name, checksum| puts "Input #{file_name} sha256=#{checksum}" }
    puts format("Finished in %.2fs.", elapsed)
  rescue Demo::ProvisioningError, Demo::NameInput::InvalidError => error
    abort error.message
  end

  desc "Create or refresh the demo tenant accounts (DEMO_PASSWORD outside production, otherwise interactive)"
  task accounts: :environment do
    guard.call
    password = Demo::ResolvePasswordService.call(environment: Rails.env, env: ENV, input: $stdin)
    organization, = Demo::ProvisionOrganizationService.call
    Demo::ProvisionAccountsService.call(organization: organization, password: password).each do |account|
      puts "#{account[:result]} #{account[:email_address]} (#{account[:role]})"
    end
  rescue Demo::ProvisioningError => error
    abort error.message
  rescue ActiveRecord::RecordInvalid => error
    abort error.record.is_a?(User) ? error.record.errors.full_messages.join(". ") : "Demo account provisioning failed."
  end
end
