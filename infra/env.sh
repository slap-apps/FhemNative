# Sourced by tools/sb.sh: which hosted environment a command works on.
#   FN_ENV=dev (default) or prod
# Sets FN_REF (the Supabase project ref from infra/environments.json). Prod asks once to type "prod", so a stray
# variable or an old shell never deploys there by accident.
FN_ENV="${FN_ENV:-dev}"
[[ $FN_ENV =~ ^(dev|prod)$ ]] || { echo "FN_ENV: dev or prod" >&2; exit 1; }
FN_REF="$(node -p "require('$(git rev-parse --show-toplevel)/infra/environments.json')['$FN_ENV'].supabase ?? ''")"
[[ -n $FN_REF ]] || { echo "no Supabase project for $FN_ENV in infra/environments.json yet" >&2; exit 1; }
if [[ $FN_ENV == prod && ${FN_CONFIRMED:-} != prod ]]; then
	read -r -p "This works on PRODUCTION ($FN_REF). Type prod to continue: " _fn_answer </dev/tty
	[[ $_fn_answer == prod ]] || { echo "stopped" >&2; exit 1; }
	FN_CONFIRMED=prod
fi
export FN_ENV FN_REF FN_CONFIRMED
