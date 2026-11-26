class Invitations::ListService < ApplicationService
  def call(scope:, filters:)
    pagination = Pagination.from(filters)
    reject_input! unless pagination.valid?

    pagination.paginate(scope.pending.includes(:role, :invited_by).order(created_at: :desc, id: :desc))
  end
end
