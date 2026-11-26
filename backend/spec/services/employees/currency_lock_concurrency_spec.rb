require "rails_helper"
require "timeout"

RSpec.describe "Salary writes and reporting currency changes", type: :service do
  self.use_transactional_tests = false

  it "validates a salary against the currency committed by a settings change that held the organization lock" do
    organization = create(:organization, status: "active")
    Roles::ProvisionDefaultsService.call(organization: organization)
    admin = create(:user, organization: organization, role: organization.roles.find_by!(system_key: Role::ADMIN_KEY))
    job_title = create(:job_title, organization: organization)
    attributes = { "employee_code" => "EMP-1", "first_name" => "Sara", "last_name" => "Malik", "country_code" => "PK",
                   "job_title_id" => job_title.id, "employment_type" => "full_time", "annual_gross_base_salary" => "85000.50" }
    writer = nil
    writer_pid = Queue.new

    organization.with_lock do
      writer = Thread.new do
        Organization.with_connection do |connection|
          writer_pid << connection.raw_connection.backend_pid
          Employees::CreateService.call(actor: admin, attributes: attributes)
        end
      rescue ActiveRecord::RecordInvalid => error
        error
      end

      Timeout.timeout(5) do
        pid = writer_pid.pop
        Organization.with_connection do |connection|
          sleep 0.01 until connection.select_value("SELECT pg_backend_pid() = ANY(pg_blocking_pids(#{pid}))")
        end
      end
      organization.update!(reporting_currency: "JPY")
    end

    expect(Timeout.timeout(5) { writer.value }).to be_a(ActiveRecord::RecordInvalid)
    expect(Employee.where(organization: organization)).to be_empty
    expect(organization.reload.reporting_currency_locked_at).to be_nil

    Employees::CreateService.call(actor: admin, attributes: attributes.merge("annual_gross_base_salary" => "8500000"))
    expect(organization.reload.reporting_currency_locked_at).to be_present
    expect { Organizations::UpdateService.call(actor: admin, attributes: { "reporting_currency" => "USD" }) }
      .to raise_error(Authorization::ChangeError) { |error| expect(error.code).to eq("currency_locked") }
  ensure
    writer&.join(5)
    if organization
      AuditLog.for_organization(organization).delete_all
      Employee.where(organization: organization).delete_all
      JobTitle.where(organization: organization).delete_all
      User.where(organization: organization).destroy_all
      organization.roles.destroy_all
      organization.destroy!
    end
  end
end
