class Employee < ApplicationRecord
  CODE_FORMAT = /\A[A-Z0-9-]+\z/
  SALARY_FORMAT = /\A\d+(?:\.(\d+))?\z/
  SALARY_LIMIT = BigDecimal("999999999999.99")

  belongs_to :organization
  belongs_to :job_title, optional: true
  belongs_to :department, optional: true

  enum :employment_type, {
    full_time: "full_time", part_time: "part_time", contractor: "contractor", temporary: "temporary"
  }, validate: true
  enum :employment_status, { active: "active", inactive: "inactive", terminated: "terminated" }, validate: true

  normalizes :employee_code, :country_code, with: ->(value) { value.strip.upcase }
  normalizes :first_name, :last_name, with: ->(value) { value.strip }
  normalizes :work_email, with: ->(value) { value.strip.downcase.presence }

  validates :employee_code, presence: true, length: { maximum: 32 }, format: { with: CODE_FORMAT, allow_blank: true },
    uniqueness: { scope: :organization_id }
  validates :first_name, :last_name, presence: true, length: { maximum: 100 }
  validates :work_email, length: { maximum: 254 }, format: { with: URI::MailTo::EMAIL_REGEXP }, allow_nil: true
  validates :country_code, presence: true, inclusion: { in: Organization::COUNTRY_CODES, allow_blank: true }
  validates :job_title_id, presence: true
  validates :annual_gross_base_salary, presence: true
  validate :salary_fits_reporting_currency, if: :annual_gross_base_salary_came_from_user?
  validate :hire_date_is_a_date
  validate :classifications_belong_to_organization
  validate :employee_code_unchanged, on: :update

  def full_name
    "#{first_name} #{last_name}"
  end

  # A job title or department deleted after validation passed fails its foreign key; report it as invalid input.
  def save_with_classifications!
    save!
  rescue ActiveRecord::InvalidForeignKey => error
    errors.add(error.message.include?("department_id") ? :department_id : :job_title_id, :invalid)
    raise ActiveRecord::RecordInvalid, self
  end

  private

  # The decimal column rounds to two places on assignment, so check the submitted value before casting.
  def salary_fits_reporting_currency
    raw = annual_gross_base_salary_before_type_cast
    return if raw.blank? || organization.nil?

    scale = organization.currency_scale
    amount = case raw
    when String
      match = raw.strip.match(SALARY_FORMAT)
      BigDecimal(match[0]) if match && match[1].to_s.length <= scale
    when Integer then BigDecimal(raw)
    when BigDecimal then raw if raw.finite? && raw.round(scale) == raw
    end
    return if amount && amount >= 0 && amount <= SALARY_LIMIT

    errors.add(:annual_gross_base_salary, :invalid)
  end

  def hire_date_is_a_date
    errors.add(:hire_date, :invalid) if hire_date.nil? && hire_date_before_type_cast.present?
  end

  def classifications_belong_to_organization
    errors.add(:job_title_id, :invalid) if job_title_id && job_title&.organization_id != organization_id
    errors.add(:department_id, :invalid) if department_id && department&.organization_id != organization_id
  end

  def employee_code_unchanged
    errors.add(:employee_code, "can't change after the employee is created") if employee_code_changed?
  end
end
