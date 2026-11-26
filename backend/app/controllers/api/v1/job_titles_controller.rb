class Api::V1::JobTitlesController < Api::V1::AuthorizedController
  before_action :set_job_title, only: %i[ update destroy ]
  after_action :verify_policy_scoped, only: %i[ index update destroy ]

  def index
    authorize JobTitle
    @classifications = Classifications::ListService.call(scope: policy_scope(JobTitle))
    render "api/v1/classifications/index"
  end

  def create
    authorize JobTitle
    name = body_params.permit(:name)[:name]
    @classification = Classifications::SaveService.call(actor: current_user, model: JobTitle, name: name)
    render "api/v1/classifications/show", status: :created
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(JobTitle)

    render_validation_errors(error.record, fields: %w[name])
  end

  def update
    authorize @job_title
    name = body_params.permit(:name)[:name]
    @classification = Classifications::SaveService.call(actor: current_user, model: JobTitle, id: @job_title.id,
      name: name)
    render "api/v1/classifications/show"
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(JobTitle)

    render_validation_errors(error.record, fields: %w[name])
  end

  def destroy
    authorize @job_title
    Classifications::DeleteService.call(actor: current_user, model: JobTitle, id: @job_title.id)
    head :no_content
  end

  private

  def set_job_title
    # Looking up within the tenant's scope makes a foreign-tenant ID the same 404 as a missing record.
    @job_title = policy_scope(JobTitle).find(params[:id])
  end
end
