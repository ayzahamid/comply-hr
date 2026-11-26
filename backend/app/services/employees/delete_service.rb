class Employees::DeleteService < ApplicationService
  def call(actor:, employee_id:)
    Authorization::TenantWriteService.call(actor: actor, permission: "employees.delete") do |organization, delegation|
      employee = organization.employees.find(employee_id)
      employee.destroy!
      # The event keeps only the code, so no name or salary survives the deletion.
      Audit::RecordService.call(action: "employees.deleted", resource: employee, organization: organization,
        actor: delegation.actor, metadata: { employee_code: employee.employee_code })
      employee
    end
  end
end
