require "net/smtp"

class NotificationDeliveryJob < ActionMailer::MailDeliveryJob
  retry_on Net::OpenTimeout, Net::ReadTimeout, Net::SMTPServerBusy, wait: :polynomially_longer, attempts: 4
end
