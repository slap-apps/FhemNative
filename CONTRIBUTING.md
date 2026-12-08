# Contributing

## Workspace

A pnpm workspace run by Nx. Always go through Nx: `pnpm nx <target> <project>`.

| Path | Project | What |
|---|---|---|
| `apps/app` | `app` | the FhemNative PWA (Nuxt 4, no server rendering) |
| `apps/website` | `website` | fhemnative.de, landing page and docs |
| `packages/fhem` | `@org/fhem` | talking to FHEM, framework-free TypeScript |
| `packages/ui` | `@org/ui` | the design system, a Nuxt layer both apps extend |
| `packages/rooms` | `@org/rooms` | rooms and the FHEM components, a Nuxt layer both apps extend (the website for its demo) |
| `fhem/` | | FHEM-side Perl modules (the websocket module) |
| `legacy/` | | the old Angular app, for reference only; Nx ignores it |

Dependency versions live in the catalogs of `pnpm-workspace.yaml`; packages refer to them with `catalog:<name>`.

## Common tasks

```bash
pnpm serve:dev:app
pnpm typecheck
pnpm nx build app
```

## Secrets

Running and building the app needs no secrets. Never commit a `.env` file (git ignores it), keys or tokens.
Production values are kept by the maintainers in the hosting and deploy settings, not in this repository.

## Pull requests

CI runs a secret scan, typecheck and the builds on every pull request. Keep changes focused, and keep exported
room configs from older versions importable: their format is the compatibility contract with existing users.
