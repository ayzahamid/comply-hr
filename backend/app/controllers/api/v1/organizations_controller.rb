class Api::V1::OrganizationsController < Api::V1::AuthorizedController
  before_action :set_organization

  def show
    authorize @organization
  end

  def update
    authorize @organization
    attributes = body_params.permit(*Organizations::UpdateService::FIELDS).to_h
    @organization = Organizations::UpdateService.call(actor: current_user, attributes: attributes)
    render :show
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Organization)

    render_validation_errors(error.record, fields: Organizations::UpdateService::FIELDS)
  end

  private

  # The tenant comes from the session, never from request parameters.
  def set_organization
    @organization = Organization.find_by(id: pundit_user.organization_id)
    raise Pundit::NotAuthorizedError unless @organization
  end
end
