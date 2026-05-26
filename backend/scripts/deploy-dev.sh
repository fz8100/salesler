#!/usr/bin/env bash
# Deploy backend to dev stage using .env.dev
# Usage: bash scripts/deploy-dev.sh
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT="$(dirname "$SCRIPT_DIR")"
ENV_FILE="$ROOT/.env.dev"

if [[ ! -f "$ENV_FILE" ]]; then
  echo "ERROR: $ENV_FILE not found. Copy .env.dev.example and fill in values." >&2
  exit 1
fi

# Export all vars from .env.dev (handles single-line escaped PEM keys)
set -a
# shellcheck disable=SC1090
source "$ENV_FILE"
set +a

echo "Deploying salesler-backend to stage: dev"
cd "$ROOT"
npx serverless deploy --stage dev
