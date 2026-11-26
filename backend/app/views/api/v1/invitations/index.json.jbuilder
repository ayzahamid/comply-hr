json.data @invitations.records, partial: "api/v1/invitations/invitation", as: :invitation
json.meta do
  json.partial! "api/v1/shared/pagination", result: @invitations
end
