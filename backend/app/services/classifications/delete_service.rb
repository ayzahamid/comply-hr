class Classifications::DeleteService < ApplicationService
  def call(actor:, model:, id:)
    raise ArgumentError, "Unsupported classification" unless Classifications::SaveService::MODELS.include?(model)

    Authorization::TenantWriteService.call(actor: actor, permission: "classifications.manage") do |organization, _delegation|
      # The row lock makes a concurrent employee assignment wait for this delete and then fail its foreign key.
      record = model.where(organization: organization).lock.find(id)
      if record.employees.exists?
        raise Authorization::ChangeError.new("classification_in_use",
          "Reassign the employees with this #{model.model_name.human.downcase} before deleting it.")
      end

      record.destroy!
    end
  end
end
