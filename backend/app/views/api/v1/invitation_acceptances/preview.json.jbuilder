json.data do
  json.organization do
    json.name @invitation.organization.name
  end
  json.email_address @invitation.email_address
  json.role do
    json.name @invitation.role.name
  end
end
