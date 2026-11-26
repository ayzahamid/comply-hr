class Employees::UpdateService < ApplicationService
  FIELDS = %w[
    first_name last_name work_email country_code job_title_id department_id employment_type employment_status hire_date
  ].freeze

  def call(actor:, employee_id:, attributes:)
    attributes = attributes.to_h.stringify_keys
    # Field names are authorized before validation, so salary input is forbidden whatever accompanies it.
    raise Pundit::NotAuthorizedError if attributes.keys.intersect?(Employees::UpdateCompensationService::FIELDS)
    unless (attributes.keys - FIELDS).empty?
      raise Authorization::ChangeError.new("validation_failed", "Check the submitted values.")
    end

    Authorization::TenantWriteService.call(actor: actor, permission: "employees.update_general") do |organization, delegation|
      employee = organization.employees.find(employee_id)
      employee.assign_attributes(attributes)
      fields = (employee.changed & FIELDS).sort
      employee.save_with_classifications!
      if fields.any?
        Audit::RecordService.call(action: "employees.updated", resource: employee, organization: organization,
          actor: delegation.actor, metadata: { fields: fields })
      end
      employee
    end
  end
end
