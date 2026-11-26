class Classifications::SaveService < ApplicationService
  MODELS = [ Department, JobTitle ].freeze

  def call(actor:, model:, name:, id: nil)
    raise ArgumentError, "Unsupported classification" unless MODELS.include?(model)

    Authorization::TenantWriteService.call(actor: actor, permission: "classifications.manage") do |organization, _delegation|
      scope = model.where(organization: organization)
      record = id ? scope.find(id) : scope.new
      record.name = name
      save_unique!(record)
      record
    end
  end

  private

  # The unique index decides between concurrent writers that both passed the uniqueness validation.
  def save_unique!(record)
    record.transaction(requires_new: true) { record.save! }
  rescue ActiveRecord::RecordNotUnique
    record.errors.add(:name, :taken)
    raise ActiveRecord::RecordInvalid, record
  end
end
