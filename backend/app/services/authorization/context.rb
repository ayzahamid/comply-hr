class Authorization::Context
  # Impersonation never exposes salaries, whatever the target can see.
  IMPERSONATION_EXCLUDED_KEYS = %w[compensation.read analytics.compensation.read].freeze

  # Policies, scopes and views authorize the session's effective user. While impersonating, that is the target
  # limited to its tenant read grants, and the actor's platform grants do not apply.
  def self.for_session(session)
    new(session&.effective_user, impersonating: session&.impersonating? || false)
  end

  def initialize(user, impersonating: false)
    @user = user
    @impersonating = impersonating
  end

  def impersonating?
    @impersonating
  end

  def organization_id
    return unless @user&.account_organization? && Authentication::EligibleUserService.call(user: @user)

    @user.organization_id
  end

  def permissions
    @permissions ||= begin
      keys = Authorization::ResolvePermissionsService.call(user: @user)
      keys = read_only(keys) if @impersonating
      keys.freeze
    end
  end

  private

  def read_only(keys)
    keys.select { |key| key.end_with?(".read") && Authorization::Catalog::ORGANIZATION_KEYS.include?(key) }.to_set -
      IMPERSONATION_EXCLUDED_KEYS
  end
end
