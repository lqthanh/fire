# syntax=docker/dockerfile:1

# Build: static files of the React app.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# Serve: unprivileged nginx (port 8080) with security headers. /config.js and
# the CSP's Keycloak origin are written from FIRE_WEB_* at start, so one
# image serves any deployment.
FROM nginxinc/nginx-unprivileged:1.29-alpine
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --chmod=755 docker/40-fire-web-config.sh /docker-entrypoint.d/40-fire-web-config.sh
COPY --from=build /app/dist /usr/share/nginx/html
USER root
RUN touch /usr/share/nginx/html/config.js \
  && chown nginx /usr/share/nginx/html/config.js
USER nginx
EXPOSE 8080
