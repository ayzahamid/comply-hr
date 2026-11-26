class Organization < ApplicationRecord
  extend FriendlyId

  has_many :roles, dependent: :restrict_with_exception
  has_many :users, dependent: :restrict_with_exception
  has_many :invitations, dependent: :restrict_with_exception
  has_many :departments, dependent: :restrict_with_exception
  has_many :job_titles, dependent: :restrict_with_exception
  has_many :employees, dependent: :restrict_with_exception
  belongs_to :initial_admin, class_name: "User", optional: true

  MAX_SLUG_LENGTH = 80
  REPORTING_CURRENCIES = %w[USD EUR GBP PKR JPY].freeze
  ZERO_DECIMAL_CURRENCIES = %w[JPY].freeze
  COUNTRY_CODES = ISO3166::Country.codes.to_set.freeze

  friendly_id :name, use: :slugged, slug_limit: MAX_SLUG_LENGTH

  enum :status, {
    pending: "pending",
    active: "active",
    rejected: "rejected",
    suspended: "suspended"
  }, validate: true, instance_methods: false

  normalizes :name, :industry, with: ->(value) { value.strip }
  normalizes :country_code, :reporting_currency, with: ->(value) { value.strip.upcase }

  validates :name, presence: true, length: { maximum: 150 }
  validates :slug, presence: true, length: { maximum: MAX_SLUG_LENGTH },
    format: { with: /\A[a-z0-9]+(?:-[a-z0-9]+)*\z/ }, uniqueness: true
  validates :industry, presence: true, length: { maximum: 100 }
  validates :country_code, presence: true, inclusion: { in: COUNTRY_CODES, allow_blank: true }
  validates :reporting_currency, presence: true, inclusion: { in: REPORTING_CURRENCIES, allow_blank: true }
  validate :initial_admin_belongs_to_organization

  # Decimal places for money in the reporting currency.
  def currency_scale
    ZERO_DECIMAL_CURRENCIES.include?(reporting_currency) ? 0 : 2
  end

  # API money strings: rounded half-up once to the currency scale, without passing through a float.
  def format_money(amount)
    whole, fraction = amount.round(currency_scale, BigDecimal::ROUND_HALF_UP).to_s("F").split(".")
    currency_scale.zero? ? whole : "#{whole}.#{fraction.to_s.ljust(currency_scale, '0')}"
  end

  def normalize_friendly_id(value)
    super(value.to_s.tr("_", " ")).delete_suffix("-")
  end

  def resolve_friendly_id_conflict(candidates)
    super.squeeze("-")
  end

  private

  def initial_admin_belongs_to_organization
    errors.add(:initial_admin, :invalid) if initial_admin && initial_admin.organization_id != id
  end
end
