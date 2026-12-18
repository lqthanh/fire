#!/bin/sh
# Runs at container start (nginx image entrypoint). From FIRE_WEB_* writes:
# - /usr/share/nginx/html/config.js: window.__FIRE_CONFIG__ for the app;
# - /etc/nginx/conf.d/fire-web-env.conf: the Keycloak origin for the CSP.
set -eu

: "${FIRE_WEB_AUTH_AUTHORITY:?FIRE_WEB_AUTH_AUTHORITY is not set}"
HTML_DIR="${FIRE_WEB_HTML_DIR:-/usr/share/nginx/html}"
CONF_DIR="${FIRE_WEB_CONF_DIR:-/etc/nginx/conf.d}"

# A JSON string body: escapes \ " and < (no </script> break-out).
json_string() {
  printf '%s' "$1" | sed -e 's/\\/\\\\/g' -e 's/"/\\"/g' -e 's/</\\u003c/g'
}

# scheme://host[:port] of the realm URL, for the CSP.
auth_origin=$(printf '%s' "$FIRE_WEB_AUTH_AUTHORITY" | sed -n 's#^\(https\{0,1\}://[A-Za-z0-9.:-]*\).*#\1#p')
if [ -z "$auth_origin" ]; then
  echo "FIRE_WEB_AUTH_AUTHORITY must be an http(s) URL" >&2
  exit 1
fi

cat > "$HTML_DIR/config.js" <<CONFIG
window.__FIRE_CONFIG__ = {
  apiUrl: "$(json_string "${FIRE_WEB_API_URL:-}")",
  authAuthority: "$(json_string "$FIRE_WEB_AUTH_AUTHORITY")",
  authClientId: "$(json_string "${FIRE_WEB_AUTH_CLIENT_ID:-fire-web}")"
};
CONFIG

cat > "$CONF_DIR/fire-web-env.conf" <<CONF
map "" \$fire_auth_origin {
  default "$auth_origin";
}
CONF
