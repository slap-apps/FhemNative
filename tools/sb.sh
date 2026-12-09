#!/usr/bin/env bash
# The Supabase CLI against one environment's hosted project, never whichever project happens to be linked:
#   tools/sb.sh dev db push                        tools/sb.sh dev functions deploy stripe-checkout
#   tools/sb.sh dev secrets set STRIPE_SECRET_KEY=…   tools/sb.sh dev config push
# Every command gets --remote=<ref> and --yes; prod asks first (infra/env.sh). Needs `pnpm install` in this checkout.
set -euo pipefail
FN_ENV="${1:?usage: tools/sb.sh dev|prod <supabase command…>}"
shift
cd "$(git rev-parse --show-toplevel)"
. infra/env.sh
exec pnpm exec supabase "$@" "--remote=$FN_REF" --yes
