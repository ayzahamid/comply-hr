class Employees::UpdateCompensationService < ApplicationService
  FIELDS = %w[annual_gross_base_salary].freeze

  def call(actor:, employee_id:, annual_gross_base_salary:)
    # Salary writes hold the organization lock so the reporting currency cannot change underneath them.
    Authorization::TenantWriteService.call(actor: actor, permission: "compensation.update", lock: true) do |organization, delegation|
      employee = organization.employees.find(employee_id)
      employee.annual_gross_base_salary = annual_gross_base_salary
      changed = employee.annual_gross_base_salary_changed?
      employee.save!
      if changed
        Organizations::LockReportingCurrencyService.call(organization: organization)
        Audit::RecordService.call(action: "employees.compensation_updated", resource: employee,
          organization: organization, actor: delegation.actor, metadata: {})
      end
      employee
    end
  end
end
