class Session < ApplicationRecord
  belongs_to :user
  # Set only while a platform administrator views the tenant app as this organization member.
  belongs_to :impersonated_user, class_name: "User", optional: true

  validates :expires_at, presence: true
  validates :user_agent, length: { maximum: 512 }, allow_nil: true
  with_options if: :impersonating? do
    validates :impersonation_started_at, :impersonation_expires_at, presence: true
    validates :impersonation_reason, inclusion: { in: Impersonation::StartService::REASONS.keys }
  end

  def impersonating?
    impersonated_user_id.present?
  end

  # The account whose tenant access a request uses. The signed-in user always stays the actor.
  def effective_user
    impersonating? ? impersonated_user : user
  end
end
