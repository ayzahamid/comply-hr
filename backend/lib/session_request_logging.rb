class SessionRequestLogging
  def initialize(app)
    @app = app
  end

  def call(env)
    if env["REQUEST_METHOD"] == "POST" && env["PATH_INFO"].match?(%r{\A/api/v1/session(?:[./]|\z)})
      # Rails logs malformed request bodies at DEBUG before parameters can be filtered.
      Rails.logger.silence(Logger::INFO) { @app.call(env) }
    else
      @app.call(env)
    end
  end
end
