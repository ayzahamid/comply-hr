class Platform::OrganizationMembersService < ApplicationService
  def call(organization:, filters:)
    pagination = Pagination.from(filters)
    reject_input! unless pagination.valid?

    members = organization.users.where(account_scope: "organization").includes(:role).order(:first_name, :last_name, :id)
    pagination.paginate(members)
  end
end
