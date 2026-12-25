#!/bin/sh
cd "$(dirname "$0")"
if [ -f .env ]; then
  exec node --env-file-if-exists=.env server.js
fi
exec node server.js
