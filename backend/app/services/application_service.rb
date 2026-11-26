class ApplicationService
  def self.call(...)
    new.call(...)
  end

  private_class_method :new

  private

  def reject_input!
    raise Authorization::ChangeError.new("validation_failed", "Check the submitted values.")
  end
end
