json.data @users.records, partial: "api/v1/users/user", as: :user
json.meta do
  json.partial! "api/v1/shared/pagination", result: @users
end
