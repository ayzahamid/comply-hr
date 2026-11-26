class Organizations::SearchRepository < ApplicationRepository
  def call(scope:, query:, status:)
    scope = scope.where(status: status) if status.present?
    if query.present?
      term = ActiveRecord::Base.sanitize_sql_like(query)
      scope = scope.where("organizations.name ILIKE ?", "%#{term}%")
    end

    scope.order(created_at: :desc, id: :desc)
  end
end
