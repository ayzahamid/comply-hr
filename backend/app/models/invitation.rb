class Invitation < ApplicationRecord
  EXPIRES_IN = 72.hours

  belongs_to :organization
  belongs_to :role
  belongs_to :invited_by, class_name: "User"
  belongs_to :accepted_user, class_name: "User", optional: true

  enum :status, { pending: "pending", accepted: "accepted", revoked: "revoked", expired: "expired" }, validate: true

  # Acceptance, revocation, and resend change these claims, so earlier links stop verifying.
  generates_token_for :acceptance, expires_in: EXPIRES_IN do
    [ status, issue_version ]
  end

  normalizes :email_address, with: ->(email) { User.normalize_value_for(:email_address, email) }

  validates :email_address, presence: true, length: { maximum: 254 }, format: { with: URI::MailTo::EMAIL_REGEXP }
  validates :expires_at, presence: true
  validates :issue_version, numericality: { only_integer: true, greater_than: 0 }
  validate :references_belong_to_organization

  def elapsed?
    expires_at <= Time.current
  end

  def usable?
    pending? && !elapsed?
  end

  private

  def references_belong_to_organization
    errors.add(:role, :invalid) if role && role.organization_id != organization_id
    errors.add(:invited_by, :invalid) if invited_by && invited_by.organization_id != organization_id
    errors.add(:accepted_user, :invalid) if accepted_user && accepted_user.organization_id != organization_id
  end
end
