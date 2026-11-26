class Employees::CreateService < ApplicationService
  FIELDS = ([ "employee_code" ] + Employees::UpdateService::FIELDS +
    Employees::UpdateCompensationService::FIELDS).freeze
  RESERVED_CODE_PREFIX = "SEED-".freeze

  def call(actor:, attributes:)
    attributes = attributes.to_h.stringify_keys
    unless (attributes.keys - FIELDS).empty?
      raise Authorization::ChangeError.new("validation_failed", "Check the submitted values.")
    end

    # Salary writes hold the organization lock so the reporting currency cannot change underneath them.
    Authorization::TenantWriteService.call(actor: actor, permission: "employees.create", lock: true) do |organization, delegation|
      employee = organization.employees.new(attributes)
      reject_reserved_code!(employee) if employee.employee_code&.start_with?(RESERVED_CODE_PREFIX)
      save_unique!(employee)
      Organizations::LockReportingCurrencyService.call(organization: organization)
      Audit::RecordService.call(action: "employees.created", resource: employee, organization: organization,
        actor: delegation.actor, metadata: { employee_code: employee.employee_code })
      employee
    end
  end

  private

  # Only the demo seed writes this namespace, through the model directly.
  def reject_reserved_code!(employee)
    employee.valid?
    employee.errors.add(:employee_code, :exclusion, message: "uses a prefix reserved for demo data")
    raise ActiveRecord::RecordInvalid, employee
  end

  # The unique index decides between concurrent creates that both passed the uniqueness validation.
  def save_unique!(employee)
    employee.transaction(requires_new: true) { employee.save_with_classifications! }
  rescue ActiveRecord::RecordNotUnique
    employee.errors.add(:employee_code, :taken)
    raise ActiveRecord::RecordInvalid, employee
  end
end
