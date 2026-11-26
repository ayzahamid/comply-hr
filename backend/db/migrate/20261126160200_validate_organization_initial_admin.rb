class ValidateOrganizationInitialAdmin < ActiveRecord::Migration[8.0]
  def up
    validate_foreign_key :organizations, :users, column: [ :id, :initial_admin_id ]
  end

  def down
    # The previous migration owns the constraint.
  end
end
