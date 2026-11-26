class Roles::ListService < ApplicationService
  def call(scope:, filters:)
    pagination = Pagination.from(filters)
    reject_input! unless pagination.valid?

    pagination.paginate(scope.includes(:permissions).order(:name, :id))
  end
end
