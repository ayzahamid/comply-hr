json.data do
  json.status @onboarding_state.fetch(:status)
  json.organization do
    json.name @onboarding_state.dig(:organization, :name)
  end
  json.can_resend_verification @onboarding_state.fetch(:can_resend_verification)
end
