class UserPermissionOverride < ApplicationRecord
  belongs_to :organization, default: -> { user&.organization }
  belongs_to :user
  belongs_to :permission

  enum :effect, { allow: "allow", deny: "deny" }, validate: true

  validates :permission_id, uniqueness: { scope: :user_id }
  validate :organization_override

  private

  def organization_override
    return unless user && permission
    return if user.account_organization? && user.organization == organization &&
      !user.role&.protected_admin? && permission.scope == "organization" &&
      !Authorization::Catalog::ADMIN_ONLY.include?(permission.key)

    errors.add(:permission, :invalid)
  end
end
