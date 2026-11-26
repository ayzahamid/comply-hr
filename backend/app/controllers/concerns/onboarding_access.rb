module OnboardingAccess
  extend ActiveSupport::Concern

  private

  def establish_onboarding_access(user)
    session[:onboarding_proof] = user.generate_token_for(:onboarding_access)
  end

  def onboarding_user
    @onboarding_user ||= User.find_by_token_for(:onboarding_access, session[:onboarding_proof]) if session[:onboarding_proof]
  end
end
