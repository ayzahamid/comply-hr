class ApplicationMailer < ActionMailer::Base
  default from: ENV.fetch("MAILER_FROM", "no-reply@example.com")
  self.delivery_job = NotificationDeliveryJob
  layout "mailer"

  private

  def frontend_link(path, token: nil)
    origin = ENV["APP_FRONTEND_URL"]
    origin ||= "#{default_url_options.fetch(:protocol, 'http')}://#{default_url_options.fetch(:host)}"
    uri = URI.parse(origin)
    uri.port = default_url_options[:port] if !ENV["APP_FRONTEND_URL"] && default_url_options[:port]
    valid_scheme = Rails.env.production? ? uri.scheme == "https" : %w[http https].include?(uri.scheme)
    unless valid_scheme && uri.host.present? && !uri.userinfo && !uri.query && !uri.fragment && [ "", "/" ].include?(uri.path)
      raise ArgumentError, "APP_FRONTEND_URL must be a frontend origin"
    end

    uri.path = path
    uri.fragment = URI.encode_www_form(token: token) if token
    uri.to_s
  end
end
