class Users::SearchRepository < ApplicationRepository
  SORTS = {
    "name" => %i[first_name last_name],
    "email" => %i[email_address],
    "created_at" => %i[created_at]
  }.freeze

  def call(scope:, query:, status:, role_id:, sort:, direction:)
    scope = scope.where(status: status) if status.present?
    scope = scope.where(role_id: role_id) if role_id
    if query.present?
      term = "%#{ActiveRecord::Base.sanitize_sql_like(query)}%"
      scope = scope.where("concat_ws(' ', users.first_name, users.last_name) ILIKE :term OR users.email_address ILIKE :term",
        term: term)
    end

    order = (SORTS.fetch(sort) + [ :id ]).index_with(direction.to_sym)
    scope.includes(:role).order(order)
  end
end
