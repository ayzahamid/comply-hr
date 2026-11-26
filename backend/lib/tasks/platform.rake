require "io/console"

namespace :platform do
  desc "Interactively provision a verified platform administrator in the selected Rails environment"
  task provision_admin: :environment do
    abort "Use an interactive terminal for platform provisioning." unless $stdin.tty?

    print "First name: "
    first_name = $stdin.gets&.strip
    print "Last name: "
    last_name = $stdin.gets&.strip
    print "Work email: "
    email_address = $stdin.gets&.strip
    confirmation = "#{Rails.env}:#{email_address}"
    print "Type #{confirmation} to confirm the target environment and identity: "
    abort "Provisioning cancelled." unless $stdin.gets&.strip == confirmation

    password = $stdin.getpass("Password: ")
    password_confirmation = $stdin.getpass("Confirm password: ")
    platform_admin = Platform::ProvisionAdminService.call(first_name: first_name, last_name: last_name,
      email_address: email_address, password: password, password_confirmation: password_confirmation)
    puts "Provisioned platform administrator ##{platform_admin.id} in #{Rails.env}."
  rescue ActiveRecord::RecordInvalid => error
    abort error.record.is_a?(User) ? error.record.errors.full_messages.join(". ") : "The audit event could not be recorded."
  rescue ActiveRecord::RecordNotUnique
    abort "That identity is already registered."
  end
end
