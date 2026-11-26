class Authorization::SyncCatalogService < ApplicationService
  def call
    Permission.transaction do
      existing = Permission.all.index_by(&:key)
      Authorization::Catalog::KEYS_BY_SCOPE.each do |scope, keys|
        keys.each do |key|
          permission = existing[key] || Permission.create_or_find_by!(key: key) { |record| record.scope = scope }
          permission.update!(scope: scope) unless permission.scope == scope
        end
      end
    end
  end
end
