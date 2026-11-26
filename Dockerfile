# syntax=docker/dockerfile:1
# Production image: builds the React SPA and serves it with the Rails API from one origin.
#
#   docker build -t complyhr .
#   docker run --env-file production.env -p 8080:80 complyhr
#
# The entrypoint runs `bin/rails db:prepare` before the web server starts. Secrets come from the
# runtime environment only; nothing secret is copied into or baked into the image.

ARG RUBY_VERSION=3.4.1
ARG NODE_VERSION=24.4.1

# Build the Vite production bundle.
FROM docker.io/library/node:${NODE_VERSION}-slim AS frontend

WORKDIR /frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build


# Shared runtime base.
FROM docker.io/library/ruby:${RUBY_VERSION}-slim AS base

WORKDIR /rails

RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y curl libjemalloc2 libpq5 && \
    rm -rf /var/lib/apt/lists /var/cache/apt/archives

ENV RAILS_ENV="production" \
    BUNDLE_DEPLOYMENT="1" \
    BUNDLE_PATH="/usr/local/bundle" \
    BUNDLE_WITHOUT="development:test"


# Install gems and copy the application.
FROM base AS build

RUN apt-get update -qq && \
    apt-get install --no-install-recommends -y build-essential libpq-dev libyaml-dev pkg-config && \
    rm -rf /var/lib/apt/lists /var/cache/apt/archives

COPY backend/Gemfile backend/Gemfile.lock ./
RUN bundle install && \
    rm -rf ~/.bundle/ "${BUNDLE_PATH}"/ruby/*/cache "${BUNDLE_PATH}"/ruby/*/bundler/gems/*/.git && \
    bundle exec bootsnap precompile --gemfile

COPY backend/ ./
RUN bundle exec bootsnap precompile app/ lib/

# Hashed assets go to public/ (long-lived cache). The entry point goes to spa/ and is rendered by
# SpaController with Cache-Control: no-cache, so a new deploy is picked up immediately.
COPY --from=frontend /frontend/dist/ ./public/
RUN mkdir -p spa log storage tmp/pids && mv public/index.html spa/index.html


# Final runtime image.
FROM base

COPY --from=build "${BUNDLE_PATH}" "${BUNDLE_PATH}"
COPY --from=build /rails /rails

RUN groupadd --system --gid 1000 rails && \
    useradd rails --uid 1000 --gid 1000 --create-home --shell /bin/bash && \
    chown -R rails:rails db log storage tmp
USER 1000:1000

# Thruster listens on HTTP_PORT (derived from PORT by the entrypoint) and proxies to Puma on 3000.
ENTRYPOINT ["/rails/bin/docker-entrypoint"]
EXPOSE 80
CMD ["./bin/thrust", "./bin/rails", "server"]
