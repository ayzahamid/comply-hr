class RolePermission < ApplicationRecord
  belongs_to :role
  belongs_to :permission

  validates :permission_id, uniqueness: { scope: :role_id }
  validate :grant_is_assignable

  private

  def grant_is_assignable
    return unless permission && role
    return if permission.scope == "organization" &&
      (role.protected_admin? || !Authorization::Catalog::ADMIN_ONLY.include?(permission.key))

    errors.add(:permission, :invalid)
  end
end
