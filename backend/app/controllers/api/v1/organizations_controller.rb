class Api::V1::OrganizationsController < Api::V1::AuthorizedController
  def show
    render json: { data: PlatformOrganizationSerializer.call(authorize(current_organization)) }
  end

  def update
    authorize current_organization
    fields = json_fields!(*Organizations::UpdateService::FIELDS)
    invalid_parameters! unless fields.values.all?(String)

    organization = Organizations::UpdateService.call(actor: Current.user, attributes: fields)
    render json: { data: PlatformOrganizationSerializer.call(organization) }
  rescue ActiveRecord::RecordInvalid => error
    raise unless error.record.is_a?(Organization)

    render_error(:unprocessable_content, "validation_failed", "Check the submitted values.",
      fields: error.record.errors.to_hash.stringify_keys.slice(*Organizations::UpdateService::FIELDS))
  end

  private

  # The tenant comes from the session, never from request parameters.
  def current_organization
    Organization.find_by(id: pundit_user.organization_id) || raise(Pundit::NotAuthorizedError)
  end
end
