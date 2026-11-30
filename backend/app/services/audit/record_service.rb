class Audit::RecordService < ApplicationService
  def call(action:, resource:, organization: nil, actor: nil, effective_user: nil, metadata: {}, request_id: Current.request_id)
    unless resource.id && valid_ownership?(resource, organization, actor, effective_user) && valid_metadata?(action, resource, metadata)
      raise ArgumentError, "Invalid audit event"
    end

    AuditLog.create!(action: action, resource_type: resource.class.name, resource_id: resource.id,
      organization: organization, actor: actor, effective_user: effective_user,
      metadata: metadata, request_id: request_id, occurred_at: Time.current)
  end

  private

  def valid_ownership?(resource, organization, actor, effective_user)
    tenant_id = organization&.id
    resource_tenant_id = resource.is_a?(Organization) ? resource.id : resource.organization_id
    return false unless resource_tenant_id == tenant_id
    return false if actor&.account_organization? && actor.organization_id != tenant_id
    return false if effective_user && (!tenant_id || effective_user.organization_id != tenant_id)

    true
  end

  def valid_metadata?(action, resource, values)
    case action
    when "roles.created"
      resource.is_a?(Role) && values.keys == [ :after ] && permission_keys?(values[:after])
    when "roles.updated"
      resource.is_a?(Role) && transition?(values) { |value| permission_keys?(value) }
    when "roles.deleted"
      resource.is_a?(Role) && values.keys == [ :before ] && permission_keys?(values[:before])
    when "users.role_assigned"
      resource.is_a?(User) && transition?(values) { |value| value.nil? || (value.is_a?(Integer) && value.positive?) }
    when "users.overrides_updated"
      resource.is_a?(User) && transition?(values) { |value| override_values?(value) }
    when "organizations.registered"
      resource.is_a?(Organization) && values == { after: "pending" }
    when "users.email_verified"
      resource.is_a?(User) && values == { before: "pending_verification", after: "active" }
    when "users.platform_admin_provisioned"
      resource.is_a?(User) && resource.account_platform? && values == { after: "active" }
    when "users.demo_provisioned"
      resource.is_a?(User) && resource.account_organization? &&
        resource.email_address.end_with?("@#{Demo::Catalog::EMAIL_DOMAIN}") &&
        values == { role_id: resource.role_id, after: "active" }
    when "users.password_reset"
      resource.is_a?(User) && values.empty?
    when "users.deactivated"
      resource.is_a?(User) && values.keys.to_set == Set[:before, :after] && values[:after] == "inactive" &&
        %w[active pending_verification].include?(values[:before])
    when "users.reactivated"
      resource.is_a?(User) && values.keys.to_set == Set[:before, :after] && values[:before] == "inactive" &&
        %w[active pending_verification].include?(values[:after])
    when "organizations.updated"
      resource.is_a?(Organization) && organization_changes?(values)
    when "invitations.created"
      resource.is_a?(Invitation) && values == { role_id: resource.role_id, after: "pending" }
    when "invitations.resent"
      resource.is_a?(Invitation) && transition?(values) { |value| value.is_a?(Integer) && value.positive? }
    when "invitations.revoked"
      resource.is_a?(Invitation) && values == { before: "pending", after: "revoked" }
    when "invitations.accepted"
      resource.is_a?(Invitation) && values == { before: "pending", after: "accepted" }
    when "employees.created", "employees.deleted"
      resource.is_a?(Employee) && values == { employee_code: resource.employee_code }
    when "employees.updated"
      resource.is_a?(Employee) && values.keys == [ :fields ] && values[:fields].is_a?(Array) && values[:fields].any? &&
        (values[:fields] - Employees::UpdateService::FIELDS).empty?
    when "employees.compensation_updated"
      resource.is_a?(Employee) && values.empty?
    when "platform.impersonation_started"
      resource.is_a?(User) && resource.account_organization? && values.keys == [ :reason_code ] &&
        Impersonation::StartService::REASONS.key?(values[:reason_code])
    when "platform.impersonation_ended"
      resource.is_a?(User) && resource.account_organization? && values.keys == [ :reason ] &&
        Impersonation::EndService::REASONS.include?(values[:reason])
    when *Organizations::LifecycleTransition::AUDIT_ACTIONS.values
      resource.is_a?(Organization) && lifecycle_metadata?(action, values)
    else
      false
    end
  end

  def transition?(values)
    values.keys.to_set == Set[:before, :after] && values.values.all? { |value| yield value }
  end

  def permission_keys?(keys)
    keys.is_a?(Array) && (keys - Authorization::Catalog::ORGANIZATION_KEYS).empty?
  end

  def lifecycle_metadata?(action, values)
    states = values.except(:reason_code)
    return false unless transition?(states) { |value| Organization.statuses.key?(value) }
    return true unless values.key?(:reason_code)

    event = Organizations::LifecycleTransition::AUDIT_ACTIONS.key(action)
    Organizations::LifecycleTransition::REASONS.fetch(event, {}).key?(values[:reason_code])
  end

  def organization_changes?(values)
    return false unless values.keys.to_set == Set[:before, :after]

    fields = values[:before].keys
    fields.any? && fields == values[:after].keys && (fields - Organizations::UpdateService::FIELDS).empty? &&
      values.values.all? { |changes| changes.values.all?(String) }
  end

  def override_values?(values)
    values.is_a?(Hash) && permission_keys?(values.keys) && (values.values - UserPermissions::UpdateService::EFFECTS).empty?
  end
end
