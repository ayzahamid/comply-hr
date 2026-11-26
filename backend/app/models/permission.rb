class Permission < ApplicationRecord
  validates :scope, inclusion: { in: Authorization::Catalog::KEYS_BY_SCOPE.keys }
  validates :key, inclusion: { in: ->(permission) { Authorization::Catalog::KEYS_BY_SCOPE.fetch(permission.scope, []) } }
end
