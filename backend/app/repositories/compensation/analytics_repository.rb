class Compensation::AnalyticsRepository < ApplicationRepository
  SALARY = "employees.annual_gross_base_salary".freeze
  MAX_BUCKETS = 10
  TOP = 10
  # Bucket widths are one of these steps times a power of ten, so range labels stay readable.
  WIDTH_STEPS = [ 1, 2, BigDecimal("2.5"), 5 ].freeze

  # scope is the tenant's filtered employee relation. Amounts are unrounded BigDecimals.
  # Every measure is a SQL aggregate, so salaries are never loaded into Ruby.
  def call(scope:, scale:)
    summary = summary(scope)
    return summary.merge(distribution: [], by_country: [], by_job_title: []) if summary[:employee_count].zero?

    summary.merge(distribution: distribution(scope, summary, scale), by_country: by_country(scope),
      by_job_title: by_job_title(scope))
  end

  private

  # The median averages the middle one or two salaries, ranked by amount then ID, in exact numeric arithmetic.
  def summary(scope)
    ranked = scope.select(Arel.sql("#{SALARY} AS salary, " \
      "ROW_NUMBER() OVER (ORDER BY #{SALARY}, employees.id) AS position, COUNT(*) OVER () AS population"))
    count, minimum, maximum, average, total, median = Employee.unscoped.from(ranked, :ranked).pick(
      Arel.sql("COUNT(*)"), Arel.sql("MIN(salary)"), Arel.sql("MAX(salary)"), Arel.sql("AVG(salary)"),
      Arel.sql("SUM(salary)"),
      Arel.sql("AVG(salary) FILTER (WHERE position IN ((population + 1) / 2, (population + 2) / 2))")
    )
    { employee_count: count, minimum: minimum, maximum: maximum, average: average, median: median, total: total }
  end

  def distribution(scope, summary, scale)
    minimum, maximum = summary.values_at(:minimum, :maximum)
    return [ { lower: minimum, upper: maximum, count: summary[:employee_count] } ] if minimum == maximum

    start, width, buckets = bucket_plan(minimum, maximum, scale)
    # The last bucket is closed, so the maximum salary falls inside it rather than past it.
    index = ActiveRecord::Base.sanitize_sql_array(
      [ "LEAST(FLOOR((#{SALARY} - ?) / ?), ?)::integer", start, width, buckets - 1 ]
    )
    counts = scope.group(Arel.sql(index)).count
    Array.new(buckets) do |position|
      lower = start + width * position
      { lower: lower, upper: lower + width, count: counts.fetch(position, 0) }
    end
  end

  # Picks the narrowest readable width, at least one currency unit, that covers the range in ten buckets or fewer.
  # Bounds are exact at the currency scale, so rounding for display never moves a salary between buckets.
  def bucket_plan(minimum, maximum, scale)
    unit = BigDecimal("1e-#{scale}")
    target = (maximum - minimum) / MAX_BUCKETS
    exponent = -scale
    loop do
      WIDTH_STEPS.each do |step|
        width = step * BigDecimal("1e#{exponent}")
        next if width < target || (width / unit).frac.nonzero?

        start = (minimum / width).floor * width
        buckets = ((maximum - start) / width).ceil
        return [ start, width, buckets ] if buckets <= MAX_BUCKETS
      end
      exponent += 1
    end
  end

  def by_country(scope)
    rows = scope.group(:country_code).pluck(:country_code, Arel.sql("COUNT(*)"), Arel.sql("AVG(#{SALARY})"))
    rows.map do |code, count, average|
      { country_code: code, country_name: country_name(code), employee_count: count, average: average }
    end.sort_by { |row| [ -row[:average], row[:country_name], row[:country_code] ] }.first(TOP)
  end

  def by_job_title(scope)
    scope.joins(:job_title).group("job_titles.id", "job_titles.name")
      .order(Arel.sql("AVG(#{SALARY}) DESC"), "job_titles.name", "job_titles.id").limit(TOP)
      .pluck("job_titles.id", "job_titles.name", Arel.sql("COUNT(*)"), Arel.sql("AVG(#{SALARY})"))
      .map do |id, name, count, average|
        { job_title: { id: id, name: name }, employee_count: count, average: average }
      end
  end

  def country_name(code)
    country = ISO3166::Country.new(code)
    country ? country.common_name || country.iso_short_name : code
  end
end
