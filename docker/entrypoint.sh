#!/bin/sh
set -eu

# Dextinity expects the site configs as base64-encoded JSON
PUBLIC_SITE_CONFIGS=$(printf '[{"name":"Kodiac","url":"https://%s","domains":{"main":"%s"},"preloginEnabled":false,"languages":["en","de"]}]' \
    "$KODIAC_HOST" "$KODIAC_HOST" | base64 -w 0)
export PUBLIC_SITE_CONFIGS

exec "$@"
