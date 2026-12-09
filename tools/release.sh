#!/usr/bin/env bash
# pnpm release: moves the branch `release` to what is on GitHub's main (never unpushed local commits). That push
# deploys prod (Cloudflare Pages, .github/workflows/deploy-supabase.yml) and runs .github/workflows/release.yml, which
# tags v<version> and publishes the FHEM bundle. Every release carries a new app version, so this refuses when the
# version in apps/app/package.json already has a tag or its release notes are missing. Only fast-forwards: prod gets
# nothing that didn't run on main first.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
fail() { echo "release: $*" >&2; exit 1; }

git fetch --quiet origin main --tags
version="$(git show origin/main:apps/app/package.json | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>console.log(JSON.parse(s).version))')"
git rev-parse -q --verify "refs/tags/v$version" >/dev/null && fail "v$version is already released: raise the version in apps/app/package.json"
for lang in de en; do
	git cat-file -e "origin/main:apps/app/release-notes/$version.$lang.md" 2>/dev/null || fail "apps/app/release-notes/$version.$lang.md is missing on main"
done

echo "Releasing $version (origin/main $(git rev-parse --short origin/main)) to production."
read -r -p "Type the version to continue: " answer </dev/tty
[[ $answer == "$version" ]] || fail "stopped"
git push origin origin/main:refs/heads/release
