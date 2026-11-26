# Deterministic synthetic employee attributes for seed numbers 1 to COUNT. Each row draws from its own PRNG
# derived from the seed and the row number, so a row never depends on which other rows were generated.
# Job titles and departments are returned by catalog name; the seed resolves them to tenant records.
class Demo::EmployeeGenerator
  COUNT = 10_000
  SEED = 20_261_127
  FIRST_HIRE_DATE = Date.new(2012, 1, 2)
  HIRE_DATE_DAYS = (Date.new(2026, 10, 30) - FIRST_HIRE_DATE).to_i + 1
  SALARY_SPREAD = 0.82..1.25
  NO_DEPARTMENT_RATE = 0.04

  def initialize(names:, seed: SEED)
    @names = names
    @seed = seed
    @titles = Demo::Catalog::JOB_TITLES.transform_values do |title|
      title.merge(country_picker: picker(title[:countries].index_with { |code| Demo::Catalog::COUNTRIES.fetch(code).first }))
    end
    @title_picker = picker(Demo::Catalog::JOB_TITLES.transform_values { |title| title[:weight] })
    @type_picker = picker(Demo::Catalog::EMPLOYMENT_TYPES.transform_values(&:first))
    @status_picker = picker(Demo::Catalog::EMPLOYMENT_STATUSES)
  end

  def attributes_for(number)
    raise ArgumentError, "Seed employee number must be between 1 and #{COUNT}" unless number.is_a?(Integer) && number.between?(1, COUNT)

    random = Random.new(@seed * 100_000 + number)
    first_name = @names.first_names[random.rand(@names.first_names.size)]
    last_name = @names.last_names[random.rand(@names.last_names.size)]
    title_name = @title_picker.call(random)
    title = @titles.fetch(title_name)
    country_code = title[:country_picker].call(random)
    employment_type = @type_picker.call(random)

    {
      employee_code: format("%s%05d", Demo::Catalog::CODE_PREFIX, number),
      first_name: first_name,
      last_name: last_name,
      work_email: "#{email_part(first_name)}.#{email_part(last_name)}.#{format('%05d', number)}@#{Demo::Catalog::EMAIL_DOMAIN}",
      country_code: country_code,
      job_title: title_name,
      department: random.rand < NO_DEPARTMENT_RATE ? nil : title[:department],
      employment_type: employment_type,
      employment_status: @status_picker.call(random),
      hire_date: FIRST_HIRE_DATE + random.rand(HIRE_DATE_DAYS),
      annual_gross_base_salary: salary(random, title, country_code, employment_type)
    }
  end

  private

  # Whole hundreds of USD are exact at every supported currency scale.
  def salary(random, title, country_code, employment_type)
    amount = title[:salary] * Demo::Catalog::COUNTRIES.fetch(country_code).last *
      Demo::Catalog::EMPLOYMENT_TYPES.fetch(employment_type).last * random.rand(SALARY_SPREAD)
    BigDecimal((amount / 100).round * 100)
  end

  def email_part(name)
    I18n.transliterate(name).downcase.gsub(/[^a-z0-9]/, "").presence || "employee"
  end

  def picker(weights)
    values = weights.keys
    bounds = weights.values.each_with_object([]) { |weight, sums| sums << (sums.last || 0) + weight }
    lambda do |random|
      draw = random.rand(bounds.last)
      values.fetch(bounds.bsearch_index { |bound| bound > draw })
    end
  end
end
