#!/usr/bin/env bash
#
# Creates .env from .env.example with freshly generated secrets.
#
# DeployForge refuses to start without JWT_SECRET and ENCRYPTION_KEY, because GitHub tokens and
# environment variables are encrypted with the latter. Both are generated here with openssl.
#
# An existing .env is never overwritten: losing ENCRYPTION_KEY makes stored secrets unrecoverable.

set -euo pipefail

root="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
example="$root/.env.example"
target="$root/.env"

if [[ ! -f "$example" ]]; then
  echo "error: .env.example not found at $example" >&2
  exit 1
fi

if [[ -f "$target" && "${1:-}" != "--force" ]]; then
  echo ".env already exists. Refusing to overwrite it."
  echo "Losing ENCRYPTION_KEY makes every stored secret unrecoverable."
  echo "Re-run with --force only if you are certain."
  exit 1
fi

if ! command -v openssl >/dev/null 2>&1; then
  echo "error: openssl is required" >&2
  exit 1
fi

umask 077
export db_secret jwt_secret encryption_key
db_secret="$(openssl rand -hex 32)"
jwt_secret="$(openssl rand -hex 48)"
encryption_key="$(openssl rand -base64 32)"
awk '
  /^(POSTGRES_PASSWORD|DATABASE_PASSWORD)=/ { sub(/=.*/, "=" ENVIRON["db_secret"]) }
  /^JWT_SECRET=/ { $0="JWT_SECRET=" ENVIRON["jwt_secret"] }
  /^ENCRYPTION_KEY=/ { $0="ENCRYPTION_KEY=" ENVIRON["encryption_key"] }
  {print}
' "$example" > "$target"
unset db_secret jwt_secret encryption_key
chmod 600 "$target"

cat <<'EOF'

Wrote .env with generated database, JWT and encryption secrets.

Next steps:
  1. Create a GitHub OAuth app and set GITHUB_CLIENT_ID / GITHUB_CLIENT_SECRET.
     Callback URL: http://localhost:8080/api/v1/auth/github/callback
  2. docker compose up -d postgres redis
  3. cd backend && ./mvnw spring-boot:run
  4. cd frontend && npm install && npm run dev

Back up ENCRYPTION_KEY. Without it, stored GitHub tokens and environment variables
cannot be decrypted.
EOF
