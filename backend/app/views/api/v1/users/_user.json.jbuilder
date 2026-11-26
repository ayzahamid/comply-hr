json.extract! user, :id, :first_name, :last_name, :email_address
if user.role
  json.role do
    json.partial! "api/v1/roles/summary", role: user.role
  end
else
  json.role nil
end
json.status user.status
json.verified user.verified_at?
json.created_at user.created_at
