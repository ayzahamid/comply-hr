module Invitations::Delivery
  def self.ensure_available!(email)
    return unless User.exists?(email_address: email)

    # Same response for members of any tenant so the inviter learns nothing about other organizations.
    raise Authorization::ChangeError.new("email_unavailable",
      "This email address can't be invited. Ask the person for a different work email.")
  end

  def self.schedule(invitation)
    ActiveRecord.after_all_transactions_commit do
      OnboardingMailer.with(invitation_id: invitation.id, issue_version: invitation.issue_version).invitation.deliver_later
    end
  end
end
