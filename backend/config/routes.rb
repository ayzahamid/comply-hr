Rails.application.routes.draw do
  # Define your application routes per the DSL in https://guides.rubyonrails.org/routing.html

  # Reveal health status on /up that returns 200 if the app boots with no exceptions, otherwise 500.
  # Can be used by load balancers and uptime monitors to verify that the app is live.
  get "up" => "rails/health#show", as: :rails_health_check

  namespace :api do
    namespace :v1 do
      get "csrf", to: "sessions#csrf"
      get "me", to: "sessions#show"
      resource :session, only: %i[ create destroy ]
      get "registration_options", to: "organization_registrations#options"
      get "registration_status", to: "organization_registrations#show"
      post "organization_registrations", to: "organization_registrations#create"
      post "email_verification", to: "email_verifications#create"
      post "email_verification/resend", to: "email_verifications#resend"
      post "password_resets", to: "password_resets#create"
      patch "password_reset", to: "password_resets#update"
      post "invitation_acceptance/preview", to: "invitation_acceptances#preview"
      post "invitation_acceptance", to: "invitation_acceptances#create"
      resources :invitations, only: %i[ index create destroy ] do
        post :resend, on: :member
      end
      resource :organization, only: %i[ show update ]
      resources :permissions, only: :index
      resources :roles, only: %i[ index show create update destroy ]
      resources :users, only: %i[ index show update ]
      patch "users/:id/role", to: "user_access#update_role"
      get "users/:id/permissions", to: "user_access#show_permissions"
      patch "users/:id/permissions", to: "user_access#update_permissions"

      # Employee management: classifications and employees.
      resources :departments, only: %i[ index create update destroy ]
      resources :job_titles, only: %i[ index create update destroy ]
      resources :employees, only: %i[ index show create update destroy ] do
        patch :compensation, on: :member, action: :update_compensation
      end

      # Analytics and dashboard reports.
      get "analytics/compensation", to: "compensation_analytics#show"
      get "dashboard/workforce", to: "workforce_dashboards#show"

      namespace :platform do
        get "overview", to: "overview#show"
        resource :impersonation, only: %i[ create destroy ]
        resources :organizations, only: %i[ index show ] do
          get :users, on: :member
          post :approve, on: :member
          post :reject, on: :member
          post :suspend, on: :member
          post :reactivate, on: :member
        end
      end
    end
  end

  # Render dynamic PWA files from app/views/pwa/* (remember to link manifest in application.html.erb)
  # get "manifest" => "rails/pwa#manifest", as: :pwa_manifest
  # get "service-worker" => "rails/pwa#service_worker", as: :pwa_service_worker

  # Defines the root path route ("/")
  # root "posts#index"

  # Same-origin React fallback. Keep this block last so every API and health route matches first.
  match "api/*path", to: "api/v1/route_not_found#show", via: :all, format: false
  constraints(->(request) { request.format.html? }) do
    root "spa#show", as: :spa_root
    get "*path", to: "spa#show", as: :spa
  end
end
