class Api::V1::DepartmentsController < Api::V1::AuthorizedController
  before_action :set_department, only: %i[ update destroy ]
  after_action :verify_policy_scoped, only: %i[ index update destroy ]

  def index
    authorize Department
    @classifications = Classifications::ListService.call(scope: policy_scope(Department))
    render "api/v1/classifications/index"
  end

  def create
    authorize Department
    name = body_params.permit(:name)[:name]
    @classification = Classifications::SaveService.call(actor: current_user, model: Department, name: name)
    render "api/v1/classifications/show", status: :created
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Department)

    render_validation_errors(error.record, fields: %w[name])
  end

  def update
    authorize @department
    name = body_params.permit(:name)[:name]
    @classification = Classifications::SaveService.call(actor: current_user, model: Department, id: @department.id,
      name: name)
    render "api/v1/classifications/show"
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Department)

    render_validation_errors(error.record, fields: %w[name])
  end

  def destroy
    authorize @department
    Classifications::DeleteService.call(actor: current_user, model: Department, id: @department.id)
    head :no_content
  end

  private

  def set_department
    # Looking up within the tenant's scope makes a foreign-tenant ID the same 404 as a missing record.
    @department = policy_scope(Department).find(params[:id])
  end
end
