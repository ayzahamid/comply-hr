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
      resources :permissions, only: :index
      resources :roles, only: %i[ index show create update destroy ]
      patch "users/:id/role", to: "user_access#update_role"
      get "users/:id/permissions", to: "user_access#show_permissions"
      patch "users/:id/permissions", to: "user_access#update_permissions"
    end
  end

  # Render dynamic PWA files from app/views/pwa/* (remember to link manifest in application.html.erb)
  # get "manifest" => "rails/pwa#manifest", as: :pwa_manifest
  # get "service-worker" => "rails/pwa#service_worker", as: :pwa_service_worker

  # Defines the root path route ("/")
  # root "posts#index"
end
