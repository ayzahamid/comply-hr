status = invitation.pending? && invitation.elapsed? ? "expired" : invitation.status

json.extract! invitation, :id, :email_address
json.role do
  json.partial! "api/v1/roles/summary", role: invitation.role
end
json.status status
json.extract! invitation, :expires_at, :created_at
json.invited_by do
  json.extract! invitation.invited_by, :first_name, :last_name
end
