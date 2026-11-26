class SessionRequestLogging
  CREDENTIAL_PATH = %r{\A/api/v1/(?:session|organization_registrations|email_verification|password_reset|password_resets)(?:[./]|\z)}

  def initialize(app)
    @app = app
  end

  def call(env)
    if %w[POST PATCH].include?(env["REQUEST_METHOD"]) && env["PATH_INFO"].match?(CREDENTIAL_PATH)
      # Rails logs malformed request bodies at DEBUG before parameters can be filtered.
      Rails.logger.silence(Logger::INFO) { @app.call(env) }
    else
      @app.call(env)
    end
  end
end
