class Session < ApplicationRecord
  belongs_to :user

  validates :expires_at, presence: true
  validates :user_agent, length: { maximum: 512 }, allow_nil: true
end
