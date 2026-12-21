#!/bin/sh
set -eu
umask 077
if [ ! -e .env ]; then
  printf 'READER_SECRET=%s\nEDITOR_SECRET=%s\n' "$(openssl rand -hex 32)" "$(openssl rand -hex 32)" > .env
fi
docker compose up -d --build
