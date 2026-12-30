#!/bin/sh
set -eu

# Dextinity expects the site configs as base64-encoded JSON
site_configs=$(printf '[{"name":"Kodiac","url":"https://%s","domains":{"main":"%s"},"preloginEnabled":false,"scope":{"domain":"main","languages":["en","de"]}}]' \
    "$KODIAC_HOST" "$KODIAC_HOST" | base64 -w 0)
export PUBLIC_SITE_CONFIGS="$site_configs"
export PRIVATE_SITE_CONFIGS="$site_configs"

exec "$@"
