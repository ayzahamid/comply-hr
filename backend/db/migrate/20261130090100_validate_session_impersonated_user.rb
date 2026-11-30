class ValidateSessionImpersonatedUser < ActiveRecord::Migration[8.0]
  def up
    validate_foreign_key :sessions, :users, column: :impersonated_user_id
  end

  def down
    # The previous migration owns the constraint.
  end
end
