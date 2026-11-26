class ApplicationPolicy
  def initialize(context, record)
    @context = context
    @record = record
  end

  class Scope
    def initialize(context, scope)
      @context = context
      @scope = scope
    end

    def resolve
      organization_id = @context.organization_id
      organization_id ? @scope.where(organization_id: organization_id) : @scope.none
    end
  end

  private

  def owns_record?
    organization_id = @context.organization_id
    organization_id.present? && @record.organization_id == organization_id
  end

  def allowed?(permission)
    @context.permissions.include?(permission)
  end
end
