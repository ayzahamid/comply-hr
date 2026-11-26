class Users::SearchRepository < ApplicationRepository
  SORTS = {
    "name" => %i[first_name last_name],
    "email" => %i[email_address],
    "created_at" => %i[created_at]
  }.freeze

  def call(scope:, query:, status:, role_id:, sort:, direction:, page:, per_page:)
    scope = scope.where(status: status) if status.present?
    scope = scope.where(role_id: role_id) if role_id
    if query.present?
      term = "%#{ActiveRecord::Base.sanitize_sql_like(query)}%"
      scope = scope.where("concat_ws(' ', users.first_name, users.last_name) ILIKE :term OR users.email_address ILIKE :term",
        term: term)
    end

    count = scope.count
    order = (SORTS.fetch(sort) + [ :id ]).index_with(direction.to_sym)
    rows = scope.includes(:role).order(order).offset((page - 1) * per_page).limit(per_page)
    { rows: rows, meta: { page: page, per_page: per_page, total_count: count,
                         total_pages: (count + per_page - 1) / per_page } }
  end
end
