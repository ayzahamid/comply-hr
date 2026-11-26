# Demo provisioning writes synthetic data. Production requires the operator to name the connected database.
class Demo::EnvironmentGuard < ApplicationService
  def call(environment:, database:, confirmation:)
    if environment.to_s == "production" && confirmation != database
      raise Demo::ProvisioningError,
        "Refusing to write demo data in production. Set DEMO_SEED_CONFIRM to the connected database name to continue."
    end

    database
  end
end
