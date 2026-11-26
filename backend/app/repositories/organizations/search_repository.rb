class Organizations::SearchRepository < ApplicationRepository
  def call(scope:, query:, status:, page:, per_page:)
    scope = scope.where(status: status) if status.present?
    if query.present?
      term = ActiveRecord::Base.sanitize_sql_like(query)
      scope = scope.where("organizations.name ILIKE ?", "%#{term}%")
    end

    count = scope.count
    rows = scope.order(created_at: :desc, id: :desc).offset((page - 1) * per_page).limit(per_page)
    { rows: rows, meta: { page: page, per_page: per_page, total_count: count,
                         total_pages: (count + per_page - 1) / per_page } }
  end
end
