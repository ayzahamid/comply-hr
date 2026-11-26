class Api::V1::EmployeesController < Api::V1::AuthorizedController
  # A general update permits the salary and code keys only so the service can answer them with 403 and 422.
  UPDATE_KEYS = (Employees::UpdateService::FIELDS + Employees::UpdateCompensationService::FIELDS +
    [ "employee_code" ]).freeze

  around_action :protect_search_logs, only: :index, if: -> { params[:q].present? }
  before_action :set_employee, only: %i[ show update update_compensation destroy ]
  after_action :verify_policy_scoped, except: :create
  helper_method :salary_organization

  def index
    authorize Employee
    @employees = Employees::ListService.call(scope: policy_scope(Employee), context: pundit_user, filters: list_filters)
  end

  def show
    authorize @employee
  end

  def create
    authorize Employee
    attributes = body_params.permit(*Employees::CreateService::FIELDS).to_h
    @employee = Employees::CreateService.call(actor: current_user, attributes: attributes)
    render :show, status: :created
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Employee)

    render_employee_errors(error.record)
  end

  def update
    authorize @employee
    attributes = body_params.permit(*UPDATE_KEYS).to_h
    @employee = Employees::UpdateService.call(actor: current_user, employee_id: @employee.id, attributes: attributes)
    render :show
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Employee)

    render_employee_errors(error.record)
  end

  def update_compensation
    authorize @employee
    compensation = body_params.permit(*Employees::UpdateCompensationService::FIELDS)
    raise ActionController::ParameterMissing, :annual_gross_base_salary unless compensation.key?(:annual_gross_base_salary)

    @employee = Employees::UpdateCompensationService.call(actor: current_user, employee_id: @employee.id,
      annual_gross_base_salary: compensation[:annual_gross_base_salary])
    render :show
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Employee)

    render_employee_errors(error.record)
  end

  def destroy
    authorize @employee
    Employees::DeleteService.call(actor: current_user, employee_id: @employee.id)
    head :no_content
  end

  private

  def set_employee
    # Looking up within the tenant's scope makes a foreign-tenant ID the same 404 as a missing record.
    @employee = policy_scope(Employee).find(params[:id])
  end

  # Unlike other lists, the employee contract rejects unknown query parameters as well as array and object values.
  def list_filters
    ActionController::Parameters.new(request.query_parameters).permit(*Employees::ListService::PARAMETERS)
  end

  # The tenant whose reporting currency formats salaries, or nil when the caller cannot read compensation.
  def salary_organization
    return @salary_organization if defined?(@salary_organization)

    @salary_organization = (Organization.find(pundit_user.organization_id) if policy(Employee).read_compensation?)
  end

  # Salary errors are reported only to callers who can read compensation.
  def render_employee_errors(employee)
    fields = Employees::CreateService::FIELDS
    fields -= Employees::UpdateCompensationService::FIELDS unless policy(Employee).read_compensation?
    render_validation_errors(employee, fields: fields)
  end
end
