# Page-number pagination for list endpoints, read from the page and per_page query parameters.
class Pagination
  DEFAULT_PER_PAGE = 25
  MAX_PER_PAGE = 100
  # Keeps the offset arithmetic within PostgreSQL's integer range.
  MAX_PAGE = 2_147_483_647

  Result = Data.define(:records, :page, :per_page, :total_count) do
    def total_pages
      (total_count + per_page - 1) / per_page
    end
  end

  attr_reader :page, :per_page

  def self.from(filters)
    new(page: filters.fetch(:page, 1), per_page: filters.fetch(:per_page, DEFAULT_PER_PAGE))
  end

  def initialize(page:, per_page:)
    @page = whole_number(page)
    @per_page = whole_number(per_page)
  end

  def valid?
    page.present? && per_page.present? && page.between?(1, MAX_PAGE) && per_page.between?(1, MAX_PER_PAGE)
  end

  def paginate(relation)
    records = relation.offset((page - 1) * per_page).limit(per_page)
    Result.new(records: records, page: page, per_page: per_page, total_count: relation.count)
  end

  private

  def whole_number(value)
    Integer(value.to_s, 10, exception: false)
  end
end
