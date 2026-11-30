class Platform::OrganizationPolicy < ApplicationPolicy
  READ = "platform.organizations.read".freeze
  REVIEW = "platform.organizations.review".freeze
  MANAGE_STATUS = "platform.organizations.manage_status".freeze
  USERS_READ = "platform.users.read".freeze

  class Scope < ApplicationPolicy::Scope
    def resolve
      @context.permissions.include?(READ) ? @scope.all : @scope.none
    end
  end

  def index?
    allowed?(READ)
  end
  alias_method :show?, :index?

  def users?
    allowed?(READ) && allowed?(USERS_READ)
  end

  def approve?
    allowed?(REVIEW)
  end
  alias_method :reject?, :approve?

  def suspend?
    allowed?(MANAGE_STATUS)
  end
  alias_method :reactivate?, :suspend?
end
