#!/bin/sh
set -eu

node dist/console.js migrate
node dist/console.js createBlockIndexViews
node dist/console.js create-default-site

exec node dist/main.js
