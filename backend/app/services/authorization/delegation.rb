class Authorization::Delegation
  attr_reader :actor

  def initialize(actor, permissions)
    @actor = actor
    @permissions = permissions
  end

  def require_keys!(keys)
    raise Pundit::NotAuthorizedError unless keys.all? { |key| @permissions.include?(key) }
  end

  def require_assignable_keys!(keys)
    reserved = Authorization::Catalog::PLATFORM_KEYS + Authorization::Catalog::ADMIN_ONLY
    raise Pundit::NotAuthorizedError if keys.intersect?(reserved)
    unless keys.all? { |key| Authorization::Catalog::ORGANIZATION_KEYS.include?(key) }
      raise Authorization::ChangeError.new("validation_failed", "Choose permissions from the supported catalog.")
    end

    require_keys!(keys)
  end

  def forbid_self!(user)
    raise Pundit::NotAuthorizedError if user.id == actor.id
  end

  def verify_transition!(user, before, after)
    changes = before ^ after
    return if changes.empty?

    forbid_self!(user)
    require_keys!(changes)
  end
end
