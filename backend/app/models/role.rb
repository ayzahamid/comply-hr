class Role < ApplicationRecord
  ADMIN_KEY = "organization_admin".freeze
  SYSTEM_KEYS = [ ADMIN_KEY, "hr_generalist", "hr_coordinator" ].freeze

  belongs_to :organization
  has_many :users, dependent: :restrict_with_exception
  has_many :invitations
  has_many :role_permissions, dependent: :destroy
  has_many :permissions, through: :role_permissions

  normalizes :name, with: ->(value) { value.strip }

  validates :name, presence: true, length: { maximum: 100 },
    uniqueness: { scope: :organization_id, case_sensitive: false }
  validates :system_key, inclusion: { in: SYSTEM_KEYS }, uniqueness: { scope: :organization_id }, allow_nil: true

  def protected_admin?
    system_key == ADMIN_KEY
  end
end
