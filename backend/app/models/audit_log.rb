class AuditLog < ApplicationRecord
  belongs_to :organization, optional: true
  belongs_to :actor, class_name: "User", optional: true
  belongs_to :effective_user, class_name: "User", optional: true

  validates :action, :resource_type, :resource_id, :occurred_at, presence: true
  validates :request_id, length: { maximum: 255 }, allow_nil: true

  scope :for_organization, ->(organization) { organization&.persisted? ? where(organization_id: organization.id) : none }

  def readonly?
    persisted? || super
  end
end
