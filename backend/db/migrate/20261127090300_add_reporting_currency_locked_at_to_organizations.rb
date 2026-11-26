class AddReportingCurrencyLockedAtToOrganizations < ActiveRecord::Migration[8.0]
  def change
    add_column :organizations, :reporting_currency_locked_at, :datetime
  end
end
