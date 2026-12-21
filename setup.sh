#!/bin/sh
set -eu
umask 077
for name in READER_SECRET EDITOR_SECRET READER_PASSWORD EDITOR_PASSWORD; do
  if ! grep -qs "^${name}=" .env; then
    value=$(openssl rand -hex 24)
    printf '%s=%s\n' "$name" "$value" >>.env
  fi
done
docker compose up -d --build
