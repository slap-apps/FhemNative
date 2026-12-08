# FhemNative

Control your [FHEM](https://fhem.de/) smart home without programming: build rooms, drop in switches, sliders,
thermostats and charts, and arrange them freely.

FhemNative is moving from the Angular/Ionic store apps to an installable web app (PWA) at
[app.fhemnative.de](https://app.fhemnative.de). The plan and its progress are in [MIGRATION.md](MIGRATION.md);
the old app's code is in [legacy/](legacy/) until the move is done.

## Development

Node 24 and pnpm 10. No secrets or accounts are needed:

```bash
pnpm install
pnpm serve:dev:app       # the app, http://localhost:3010
pnpm serve:dev:website   # fhemnative.de
```

See [CONTRIBUTING.md](CONTRIBUTING.md) for how the workspace is laid out.

## License

MIT, © Slap Apps. See [LICENSE](LICENSE).
