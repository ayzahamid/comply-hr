class User < ApplicationRecord
  has_secure_password reset_token: false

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
  validates :password, length: { minimum: 12 }, allow_nil: true
  validates :organization, presence: true, if: :account_organization?
  validates :organization, absence: true, if: :account_platform?
  validates :role, absence: true, if: :account_platform?
  validates :verified_at, presence: true, if: :active?
  validate :role_belongs_to_organization

  private

  def role_belongs_to_organization
    errors.add(:role, :invalid) if role && role.organization_id != organization_id
  end
end
