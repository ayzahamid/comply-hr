class Organizations::LifecycleTransition < ApplicationService
  TRANSITIONS = {
    approve: [ "pending", "active" ],
    reject: [ "pending", "rejected" ],
    suspend: [ "active", "suspended" ],
    reactivate: [ "suspended", "active" ]
  }.freeze
  private_constant :TRANSITIONS

  AUDIT_ACTIONS = {
    approve: "organizations.approved", reject: "organizations.rejected",
    suspend: "organizations.suspended", reactivate: "organizations.reactivated"
  }.freeze

  REASONS = {
    reject: {
      "insufficient_information" => "Insufficient registration information",
      "duplicate_registration" => "Duplicate registration",
      "eligibility_requirements" => "Eligibility requirements not met"
    },
    suspend: {
      "security_review" => "Security review",
      "organization_request" => "Organization request",
      "policy_violation" => "Policy violation"
    }
  }.freeze

  def call(organization_id:, action:, actor:, reason_code:)
    from, to = TRANSITIONS.fetch(action)
    Organization.transaction(requires_new: true) do
      organization = Organization.lock.find(organization_id)
      reviewer = reauthorize(organization, action, actor)
      unless organization.status == from
        raise Organizations::InvalidTransitionError, "Cannot #{action} an organization with status #{organization.status}"
      end
      validate_reason!(action, reason_code, required: reviewer.present?)
      if action == :approve && !Organizations::ApprovalEligibility.ready?(organization)
        raise Authorization::ChangeError.new("approval_not_ready", "The initial administrator must be verified and able to manage access.")
      end

      organization.update!(status: to, status_changed_at: Time.current)
      Authorization::RequireAdministratorService.call(organization: organization) if to == "active"
      if action == :suspend
        sessions = Session.where(user_id: organization.users.select(:id))
        Authentication::RevokeSessionsService.call(scope: sessions, revoked_at: organization.status_changed_at)
      end

      metadata = { before: from, after: to }
      metadata[:reason_code] = reason_code if reason_code
      Audit::RecordService.call(action: AUDIT_ACTIONS.fetch(action), resource: organization,
        organization: organization, actor: reviewer, metadata: metadata)
      schedule_notice(organization, action, reason_code)
      organization
    end
  end

  private

  def reauthorize(organization, action, actor)
    return unless actor

    reviewer = User.lock.find(actor.id)
    context = Authorization::Context.new(reviewer)
    Pundit::Context.new(user: context).authorize([ :platform, organization ], query: "#{action}?", policy_class: nil)
    reviewer
  end

  def validate_reason!(action, reason_code, required:)
    reasons = REASONS.fetch(action, {})
    return if reasons.key?(reason_code) || (reason_code.nil? && (!required || reasons.empty?))

    raise Authorization::ChangeError.new("validation_failed", "Choose an approved reason for this action.")
  end

  def schedule_notice(organization, action, reason_code)
    return unless organization.initial_admin_id

    ActiveRecord.after_all_transactions_commit do
      OnboardingMailer.with(organization_id: organization.id, status: organization.status, transition: action.to_s,
        transition_at: organization.status_changed_at.iso8601(6), reason_code: reason_code).lifecycle.deliver_later
    end
  end
end
