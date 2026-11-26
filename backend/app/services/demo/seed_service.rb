# Seeds the demo tenant with generated employees SEED-00001 to SEED-<count>. Existing managed rows are reused
# untouched, so edits survive and an interrupted run resumes after its committed batches. Each batch is one
# transaction that holds the organization lock, records the reporting currency lock, and validates every row.
class Demo::SeedService < ApplicationService
  def call(names:, batch_size:, count: Demo::EmployeeGenerator::COUNT)
    raise ArgumentError, "The batch size must be between 1 and #{count}" unless batch_size.is_a?(Integer) && batch_size.between?(1, count)

    organization, organization_created = Demo::ProvisionOrganizationService.call
    expected = (1..count).index_by { |number| format("%s%05d", Demo::Catalog::CODE_PREFIX, number) }
    existing = managed_codes(organization)
    unexpected = existing - expected.keys
    if unexpected.any?
      raise Demo::ProvisioningError,
        "Organization #{organization.slug} has #{unexpected.size} unexpected employee code(s) in the #{Demo::Catalog::CODE_PREFIX} namespace. Review them before seeding."
    end

    departments, departments_created = provision(organization.departments, Demo::Catalog::DEPARTMENTS)
    job_titles, job_titles_created = provision(organization.job_titles, Demo::Catalog::JOB_TITLES.keys)
    generator = Demo::EmployeeGenerator.new(names: names)
    missing = expected.except(*existing).values
    batches = missing.each_slice(batch_size).to_a
    batches.each { |numbers| create_batch(organization, numbers, generator, departments, job_titles) }

    total = managed_codes(organization).size
    raise Demo::ProvisioningError, "Expected #{count} managed employees, found #{total}." unless total == count

    { organization: organization, organization_created: organization_created, created: missing.size,
      reused: existing.size, total: total, batches: batches.size, batch_size: batch_size,
      departments_created: departments_created, job_titles_created: job_titles_created }
  end

  private

  def managed_codes(organization)
    organization.employees.where("employee_code LIKE ?", "#{Demo::Catalog::CODE_PREFIX}%").pluck(:employee_code)
  end

  # Matches catalog names case-insensitively, like the tenant uniqueness rule, and creates the missing ones.
  def provision(scope, names)
    records = scope.index_by { |record| record.name.downcase }
    created = 0
    names.each do |name|
      next if records.key?(name.downcase)

      records[name.downcase] = scope.create!(name: name)
      created += 1
    end
    [ records, created ]
  end

  def create_batch(organization, numbers, generator, departments, job_titles)
    Organization.transaction do
      organization.lock!
      Organizations::LockReportingCurrencyService.call(organization: organization)
      numbers.each do |number|
        attributes = generator.attributes_for(number)
        Employee.create!(**attributes, organization: organization,
          job_title: job_titles.fetch(attributes[:job_title].downcase),
          department: attributes[:department] && departments.fetch(attributes[:department].downcase))
      end
    end
  end
end
