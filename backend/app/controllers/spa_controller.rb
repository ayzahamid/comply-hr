# Serves the built React entry point for client-side routes on the API origin.
class SpaController < ApplicationController
  def show
    index = Pathname(Rails.configuration.x.spa_index_path)
    return head :not_found unless index.file?

    # Hashed assets are cached for a year; the entry point must revalidate so a deploy takes effect.
    response.headers["Cache-Control"] = "no-cache"
    render file: index, layout: false, content_type: "text/html"
  end
end
