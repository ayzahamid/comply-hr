require "rails_helper"
require "timeout"

# A job title deleted while an employee write that references it waits on the row lock.
RSpec.describe "Classification delete racing an employee write", type: :service do
  self.use_transactional_tests = false

  after do
    Employee.where(organization: @organization).delete_all
    JobTitle.where(organization: @organization).delete_all
    AuditLog.where(organization: @organization).delete_all
    @organization.update_columns(initial_admin_id: nil)
    User.where(organization: @organization).delete_all
    RolePermission.where(role_id: Role.where(organization: @organization).select(:id)).delete_all
    Role.where(organization: @organization).delete_all
    @organization.delete
  end

  it "rejects the waiting employee write as invalid input instead of a database error" do
    @organization = create(:organization, name: "Race Works", status: "active")
    Roles::ProvisionDefaultsService.call(organization: @organization)
    admin = create(:user, organization: @organization, role: @organization.roles.find_by!(system_key: Role::ADMIN_KEY))
    job_title = create(:job_title, organization: @organization)
    deleted = Queue.new
    release = Queue.new
    allow_any_instance_of(JobTitle).to receive(:destroy!).and_wrap_original do |original|
      result = original.call
      deleted << true
      release.pop
      result
    end

    deleter = Thread.new do
      JobTitle.with_connection { Classifications::DeleteService.call(actor: admin, model: JobTitle, id: job_title.id) }
    end
    Timeout.timeout(5) { deleted.pop }

    writer_pid = Queue.new
    writer = Thread.new do
      Employee.with_connection do |connection|
        writer_pid << connection.raw_connection.backend_pid
        Employees::CreateService.call(actor: admin, attributes: {
          "employee_code" => "EMP-RACE", "first_name" => "Sara", "last_name" => "Malik", "country_code" => "PK",
          "job_title_id" => job_title.id, "employment_type" => "full_time", "annual_gross_base_salary" => "1.00"
        })
      end
    rescue StandardError => error
      error
    end
    Timeout.timeout(5) do
      pid = writer_pid.pop
      Employee.with_connection do |connection|
        sleep 0.01 until connection.select_value("SELECT cardinality(pg_blocking_pids(#{pid})) > 0")
      end
    end
    release << true
    Timeout.timeout(5) { deleter.value }

    expect(Timeout.timeout(5) { writer.value }).to be_a(ActiveRecord::RecordInvalid)
  end
end
