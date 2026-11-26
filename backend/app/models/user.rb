class User < ApplicationRecord
  has_secure_password
  generates_token_for :email_verification, expires_in: 24.hours do
    [ Digest::SHA256.hexdigest(email_address), verified_at&.iso8601(6) ]
  end
  generates_token_for :onboarding_access, expires_in: 30.minutes do
    [ Digest::SHA256.hexdigest(email_address), password_salt&.last(10) ]
  end

  belongs_to :organization, optional: true
  belongs_to :role, optional: true
  has_many :sessions, dependent: :destroy
  has_many :permission_overrides, -> { includes(:permission) }, class_name: "UserPermissionOverride", dependent: :destroy

  enum :status, { pending_verification: "pending_verification", active: "active", inactive: "inactive" }, validate: true
  enum :account_scope, { organization: "organization", platform: "platform" }, prefix: :account, validate: true

  normalizes :email_address, with: ->(email) { email.strip.downcase }
  normalizes :first_name, :last_name, with: ->(name) { name.strip }

  validates :first_name, :last_name, presence: true, length: { maximum: 100 }
  validates :email_address, presence: true, length: { maximum: 254 },
    format: { with: URI::MailTo::EMAIL_REGEXP }, uniqueness: true
  validates :password, length: { minimum: 12 }, format: { with: /\A[^\x00]*\z/ }, allow_nil: true
  validates :organization, presence: true, if: :account_organization?
  validates :organization, absence: true, if: :account_platform?
  validates :role, absence: true, if: :account_platform?
  validates :verified_at, presence: true, if: :active?
  validate :role_belongs_to_organization

  def awaiting_email_verification?
    account_organization? && pending_verification? && !verified_at?
  end

  def password_recovery_available?
    return active? && verified_at? && organization_id.nil? if account_platform?

    account_organization? && !inactive? && organization_id.present?
  end

  private

  def role_belongs_to_organization
    errors.add(:role, :invalid) if role && role.organization_id != organization_id
  end
end
