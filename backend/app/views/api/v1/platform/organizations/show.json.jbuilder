admin = @organization.initial_admin

json.data do
  json.partial! "api/v1/organizations/organization", organization: @organization
  json.approval_ready @organization.status == "pending" && Organizations::ApprovalEligibility.ready?(@organization)
  if admin
    json.initial_admin do
      json.extract! admin, :first_name, :last_name, :email_address
      json.verified admin.verified_at?
    end
  else
    json.initial_admin nil
  end
  json.lifecycle_reasons Organizations::LifecycleTransition::REASONS
  json.impersonation_reasons Impersonation::StartService::REASONS
  json.team_count @organization.users.count
  json.employee_count @organization.employees.count
end
