require "io/console"

# Demo account passwords come from secure terminal input, or from DEMO_PASSWORD outside production.
class Demo::ResolvePasswordService < ApplicationService
  def call(environment:, env:, input:)
    password = env["DEMO_PASSWORD"]
    if password.present?
      if environment.to_s == "production"
        raise Demo::ProvisioningError, "DEMO_PASSWORD is not accepted in production. Enter the password interactively."
      end

      return password
    end
    raise Demo::ProvisioningError, "Provide DEMO_PASSWORD or an interactive terminal for the demo password." unless input.tty?

    password = input.getpass("Demo account password: ")
    raise Demo::ProvisioningError, "The password confirmation did not match." unless input.getpass("Confirm password: ") == password

    password
  end
end
