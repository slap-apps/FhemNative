# FhemNative → Nuxt PWA migration plan

Goal: replace the Angular/Ionic/Capacitor/Electron app (Play Store account gone) with an installable Nuxt 4 PWA,
in a pnpm + Nx workspace set up the same way as `Slap-Apps-Websites-Nuxt` and `Smart-Sprinkler`, with a new look,
Stripe subscriptions under Slap Apps, and the same release flow as Smart-Sprinkler. The repo stays public.

## What exists today (Angular 17, ~28k LOC)

- **FHEM connection**: `libs/services/src/lib/fhem.service.ts`, WebSocket only. Two profile types: `fhemweb`
  (FHEMWEB `?XHR=1&inform=…`, raw `jsonlist2`) and `websocket` (FHEM websocket module, JSON subprotocol).
  Profiles are tried in order, reconnect loop, 50 ms request batching, basic auth in the URL, no CSRF handling.
  Shared config: the whole room config is stored as JSON in a FHEM reading and synced live.
- **Data**: `@ionic/storage` keys `rooms`, `connectionProfiles`, `theme`, `language`, `grid`, `sharedConfig`,
  `customColors`, `colorFavs`, `commandFavs`, … Types in `libs/types`. Export/import JSON `{type, versionCode, data}`,
  also as a QR code (ML Kit scanner).
- **29 FHEM components** (`libs/fhem-components`): box, clock, line, button, button-menu, button-multistate,
  circle-menu, switch, color-picker, input, select, time-picker, circle-slider, slider, thermostat, weather chart
  (ngx-charts/d3 + swiper), html, icon, iframe, image, label, table, and the containers box-container, picker, popup,
  swiper, tabs, grouper.
- **Editor**: grid with snapping, move/resize, multi-select, context menu, undo/redo, copy/paste, Ctrl hotkeys,
  room sidebar with groups and colors, component creator.
- **Other**: sandbox/demo mode (fake FHEM service), release notes, dark/bright theme + custom colors,
  icon packs (Ionicons, FontAwesome, MDI, KNX-UF), i18n (`de.json` ~2600 lines, `en.json` is empty).
- **Docs site** (`apps/fhem-native-docs`, Firebase Hosting): landing, YAML docs/guides, per-component docs,
  playground (sandbox), config converter, icon browser, legal pages.
- **In-app purchases**: monthly support subscriptions `membership_monthly_1/2/5/10` (Play, App Store) through
  cordova-plugin-purchase. Nothing is gated behind them today.
- **Gone with the stores**: Electron desktop app, Capacitor plugins. Haptics, Keyboard, ScreenOrientation,
  Firebase SDK, recaptcha, cookie service are installed but unused.

## Target workspace

```
FhemNative/
├─ apps/
│  ├─ app/          @org/app      Nuxt 4 SPA (ssr: false) + @vite-pwa/nuxt  → app.fhemnative.de + FHEM bundle
│  └─ website/      @org/website  Nuxt 4 landing + docs, prerendered        → fhemnative.de
├─ packages/
│  ├─ fhem/         @org/fhem     framework-free TS: types, both connection protocols, demo backend (vitest)
│  ├─ ui/           @org/ui       Nuxt layer: FhemNative design system (theme.css, app.config.ts), shared components, i18n base
│  └─ rooms/        @org/rooms    Nuxt layer: room canvas, the 28 FHEM components, their definitions, icons, demo data
│  └─ relay/        (later, if chosen) Cloudflare Worker + Durable Objects for remote access
├─ fhem/            (later, if chosen) the FHEM relay module, shipped through controls_fhemnative.txt
├─ supabase/        migrations + Edge Functions (accounts, Stripe), as in Smart-Sprinkler
├─ infra/           environments.json (dev/prod refs), env.sh, README.md (setup, release, secrets)
├─ tools/           sb.sh, release script, FHEM bundle builder
├─ legacy/          the Angular workspace, moved as-is for reference; deleted at the end
├─ pnpm-workspace.yaml  catalogs: nuxt, tooling, icons, testing, utils, server (versions copied from Smart-Sprinkler)
├─ nx.json          @nx/js/typescript + @nx/nuxt/plugin, as in the references
└─ tsconfig.base.json, .nvmrc (24), .prettierrc, CLAUDE.md, CONTRIBUTING.md, LICENSE, .env.example, .gitignore
```

The FHEM components live in `apps/app` only. The website's playground links to `app.fhemnative.de/sandbox`
instead of embedding the editor, so no third package is needed.

## Library mapping

| Angular / Ionic                         | Nuxt                                                         |
|-----------------------------------------|--------------------------------------------------------------|
| Ionic components, SCSS themes           | `@nuxt/ui` v4 + Tailwind 4 with the new design system (below) |
| ngx-translate                           | `@nuxtjs/i18n`, keep `de.json`, translate `en.json`          |
| `@ionic/storage`                        | VueUse `useLocalStorage`, same keys and JSON shapes          |
| rxjs `WebSocketSubject`                 | native `WebSocket` in `@org/fhem`, Vue reactivity in the app |
| angular2-hotkeys, transform directives  | VueUse `onKeyStroke` / pointer events composables            |
| ngx-charts + d3 (weather only)          | copy Smart-Sprinkler's `charts` component if it fits, else d3-shape SVG |
| swiper 8                                | CSS scroll-snap                                              |
| angularx-qrcode                         | `@vueuse/integrations` `useQRCode`                          |
| ML Kit barcode scanner                  | `BarcodeDetector` + `barcode-detector` polyfill (iOS)         |
| Capacitor Filesystem / FilePicker       | Blob download / Web Share, `<input type="file">`              |
| StatusBar, SplashScreen                 | `theme-color` meta, PWA manifest                              |
| Ionicons, FA, MDI, KNX-UF               | Iconify collections + a custom KNX-UF collection, with a name map for old configs |
| cordova-plugin-purchase                 | Stripe Checkout + Customer Portal through Supabase (below)   |
| Electron                                | dropped (the PWA installs on desktop)                         |
| Firebase Hosting                        | Cloudflare Pages, as in the references                       |

## Compatibility rules (non-negotiable)

1. Old exports (`FhemNative-Export-*.json`) and the shared-config reading must import unchanged. Keep the types
   and `versionCode`; map only icon names. Users move over via export → import, since storage cannot be carried
   across apps.
2. Everything the app can do today stays free. Paid features are new features only.
3. The app works fully without an account and without any backend: an account is only needed to subscribe.

## Reaching FHEM: hosted + FHEM bundle on every release

A PWA on `https://app.fhemnative.de` cannot open `ws://192.168.x.x:8083` (mixed content, plus Chrome's Private
Network Access checks), and browsers do not reliably send `user:pass@` credentials in WebSocket URLs. So every
release ships two builds from the same code:

- **Hosted** (`app.fhemnative.de`): installable PWA. Needs `wss://` on FHEM (valid cert, e.g. a reverse proxy).
- **FHEM bundle**: a static build (hash router, relative base, no service worker) served by FHEMWEB from its `www/`
  folder. Same origin as FHEM: no mixed content, no CORS, the browser handles basic auth. Shipped as a zip on the
  GitHub release **and** as a FHEM `controls_fhemnative.txt`, so users install and update with FHEM's own
  `update all https://fhemnative.de/fhem/controls_fhemnative.txt`.

Calls from the bundle to Supabase/Stripe are plain HTTPS from an HTTP page, which browsers allow. Stripe Checkout
always returns to `app.fhemnative.de/account`; the bundle opens it in a new tab and picks up the subscription on focus.

Checked against a real FHEM (rev. 29494, 2026-12-08):
- **Hosted over `ws://` is impossible**: the browser throws `SecurityError` before connecting from any HTTPS page.
  The app should say so when a profile without WSS is used on app.fhemnative.de (phase 3).
- **Same origin works**: a page served by FHEMWEB opens the websocket on `/` and `/fhem` and gets answers in ~25 ms.
- **Where the bundle lives**: FHEMWEB serves `www/<dir>/<file>` at `/fhem/<dir>/<file>`, so the bundle is opened as
  `http://<fhem>:8083/fhem/fhemnative/index.html`. The file name is required (`/fhem/fhemnative/` alone is a 404).
  So the bundle build needs relative asset paths, a hash router (no fallback to `index.html`) and no service worker.
- **Files**: `js`, `css`, `html`, `png`, `svg` get correct MIME types; anything else is served as `text/<ext>`
  (fonts as `text/woff2`), so the bundle sticks to those types where it can. Static files are cacheable for 15
  minutes with an ETag, so an update shows up within 15 minutes at most.
- **CSRF is no issue**: FHEMWEB checks login once at the websocket handshake and runs websocket frames without a
  CSRF token (`01_FHEMWEB.pm`, `FW_Read`).

Still open (the test FHEM has neither): `wss://` behind a reverse proxy, a self-signed certificate, and basic auth.
Browsers can't set an `Authorization` header on a websocket; whether they send `user:pass@` from the URL is untested.
In the bundle it doesn't matter: the browser already logged in for the page and sends the same login.

## Subscriptions (Stripe, Slap Apps as merchant)

Slap Apps is a company, so there are no donations: the old support memberships become regular subscriptions.

- **Backend**: a Supabase project per environment (dev/prod), as in Smart-Sprinkler.
  - Auth: email code sign-in (reuse the `Login/Code` pattern from Smart-Sprinkler's ui package).
  - Table `subscriptions` (user, Stripe customer, price, status, `current_period_end`); RLS: users read their own row only.
  - Edge Functions: `stripe-checkout` (creates a Checkout Session), `stripe-portal` (Customer Portal for cancel,
    payment method, invoices), `stripe-webhook` (verifies the signature, the only writer of `subscriptions`).
  - Stripe Tax for VAT (OSS), Stripe-generated invoices, prices and products defined in Stripe, not in code.
- **App**: one composable `useEntitlement(feature)` that answers from the signed-in user's subscription, cached
  with its period end so the FHEM bundle keeps working offline until then. Paid features check only through it.
- **Two kinds of subscription** (prices live in Stripe, not in code; at launch only Supporter is offered):
  - **Supporter**: what users paid for so far (1.99 €/month, optional). No features, maybe a badge in the app.
  - **Plus**: the paid features. May include Supporter.
- **Paid features are what a server does for you.** In a public MIT repo any client-only check can be patched out,
  so the features worth charging for run on our side, where the check is real. Candidates, first one undecided:
  - **Remote access relay** (strongest candidate, see below)
  - cloud backup and sync of rooms across devices and FHEM instances (the reading-based shared config stays free)
  - push notifications triggered by FHEM events (FHEM calls a webhook, an Edge Function sends web push)
  - extra design themes / component packs (client-side only, so a soft gate; accepted as such)
- **Legal**: AGB, Widerrufsbelehrung for digital services, privacy update (Stripe, Supabase, relay), imprint as Slap Apps.
  All legal texts live on slap-apps.de, not on fhemnative.de: the website footer and the app's settings link to them
  directly: `/impressum`, `/datenschutz#zusatz-fhemnative`, and `/agb-fhemnative` (consumer terms with the
  Widerrufsbelehrung; the general `/agb` are B2B only). The privacy policy names FhemNative's processing
  (Supabase, Stripe, relay, push, Cloudflare); the AGB cover the FhemNative subscriptions (scope, billing, cancelling
  in the Customer Portal); Stripe's public details point to the slap-apps.de terms and privacy URLs, and Checkout
  collects consent to the terms and to the early start of the digital service.
- **Existing subscribers**: Play subscriptions ended with the account. iOS stays live for now: App Store subscribers
  are told (app store text, a last iOS update, website, release note) to cancel in the App Store and move to
  app.fhemnative.de; there is no automatic move to Stripe. The iOS update only points to the new app and does not
  mention paying outside the App Store, so it passes review.

### Candidate: remote access relay

Users control FHEM over the mobile network without opening ports, DynDNS or certificates. It also removes the
`wss://` requirement for the hosted PWA, since the app talks only to our relay.

- **FHEM side**: a small FHEM module (Perl, e.g. `98_FhemNativeRelay.pm`) that opens an *outbound* websocket to the
  relay and passes messages to the local FHEM. Installed and updated through the same `controls_fhemnative.txt`.
  Fits the agreement with FHEM; no extra software on the user's machine.
- **Relay**: a Cloudflare Worker with one Durable Object per FHEM instance (websockets with hibernation, cheap when
  idle). New project `apps/relay`, deployed with the same `main`/`release` flow.
- **Auth**: the app sends the user's Supabase token, the FHEM module a per-instance key created in the app when
  pairing. The relay checks `useEntitlement('relay')` on our side, so the gate is real.
- **Privacy**: the relay sees every command to someone's home. Decide before building: end-to-end encryption
  between app and module (the relay only forwards bytes) or a clear statement in the privacy policy. E2E is the
  better selling point and keeps us out of the data.
- **Limits**: rate limits and a message size cap per instance; the relay never stores messages.

## Public repo: what is public, what stays ours

Anyone must be able to `git clone && pnpm install && pnpm nx serve app` with **no secrets at all**:
the app runs against a real FHEM or in demo mode, and account features hide themselves when no Supabase URL is set.

| Kind | Examples | Where it lives |
|---|---|---|
| Public by design | Supabase URL + publishable key, Stripe publishable key, VAPID public key, project refs in `infra/environments.json` | committed or Cloudflare Pages variables; safe because RLS and the functions guard the data |
| Secret, runtime | Stripe secret key, webhook signing secret, Supabase secret key, VAPID private key | Supabase function secrets only (`tools/sb.sh <env> secrets set`) |
| Secret, deploy | `SUPABASE_ACCESS_TOKEN` | GitHub Environments `dev` / `production`; `production` limited to the `release` branch with required reviewers |
| Local only | personal `.env`, prod data dumps | git-ignored; `.env.example` documents every variable without values |

Rules that keep it that way:
- CI that runs on pull requests (forks included) uses no secrets: install, typecheck, test, build, FHEM bundle build.
  Deploy workflows run only on pushes to `main` / `release`, which only maintainers can push to.
- Branch protection on `main` and `release`; `release` only moves by fast-forward through `pnpm release`.
- Cloudflare Pages: no preview builds for fork PRs; production variables only on the `release` branch.
- Contributors who work on account features run `supabase start` locally and their own Stripe test account
  with `stripe listen`; CONTRIBUTING.md describes both.
- One `gitleaks` scan of the full history before the restructure, and as a CI step from then on.
- Add a root `LICENSE`: MIT, copyright Slap Apps (today only `apps/legacy/LICENSE`, MIT 2021 Syrex-o; the
  agreement with FHEM covers the change).

## Release pipeline (as in Smart-Sprinkler, plus the FHEM bundle)

| Branch | Apps (Cloudflare Pages) | Supabase (GitHub Actions) | FHEM bundle |
|---|---|---|---|
| `main` | preview builds, dev variables | dev | built as a CI artifact |
| `release` | app.fhemnative.de, fhemnative.de, prod variables | prod | GitHub release + controls file |

1. Push to `main`: migrations and functions go to dev, Cloudflare builds previews. Check there.
2. `pnpm release` fast-forwards `release` to GitHub's `main` (never unpushed local commits). It refuses if
   `apps/app/package.json`'s version already has a tag, so every release carries a new version.
3. The push to `release` deploys prod and runs a release workflow: builds the FHEM bundle, tags `v<version>`,
   creates the GitHub release with the zip and the release notes, and publishes the files + `controls_fhemnative.txt`
   under `fhemnative.de/fhem/`.
4. Release notes are one file per version in the app (shown in the app's release notes page, as today) and are
   reused for the GitHub release text.

`infra/README.md` documents environments, the one-time prod setup (Supabase project, Stripe live keys and webhook,
Cloudflare variables, auth email settings) and the release steps, like Smart-Sprinkler's.

## New design

Decided (2026-12-08), reviewed in `design/preview.html` (plain HTML, open in a browser):

- **One design language**, following the user's dark smart-home references and Smart-Sprinkler's app: General Sans,
  medium weights; flat elevated cards (radius 26, lists 22) with a small label row; header with mark, status dot and
  title; round icon buttons; bottom sheets with grip; a floating dock instead of a tab bar; settings with group
  labels, value chips and a sliding pill toggle. Active devices invert their tile; thermostat and brightness are
  glowing 270° arcs.
- **Themes = colour world × mode.** Worlds: **Glut** (default, the Slap Apps orange: Tailwind orange 500/600),
  **Limette** (Smart-Sprinkler's lime), **Polar**, **Aurora**; each in dark (default) and light. A world sets the
  hue of the greys and its accents; the mode builds the surfaces. Primary fills of Glut and Limette carry dark
  text; primary text on light surfaces uses a darker shade so it stays readable.
- **Where it lives**: `packages/ui/assets/css/theme.css` maps the tokens onto Nuxt UI's variables (`--ui-bg*`,
  `--ui-text*`, `--ui-border*`, `--ui-primary`, `--ui-secondary`) plus `--fn-on-primary`, `--fn-primary-text`,
  `--fn-glow`. The world is `data-palette` on `<html>` (`usePalette()`, kept per device, plugin
  `plugins/palette.ts`); the mode is Nuxt UI's colour mode. Pill buttons and the dark text on primary fills are set
  in `app.config.ts`.
- **Mark and icons**: the old roof with signal arcs, redrawn (`LogoMark.vue`, in the primary colour). App icons
  are generated from `design/app-icon.svg` (the mark inside the mask safe zone on Glut's dark background) with
  `sips`; the manifest lists the 512 icon as maskable too.
- **Still to do**: the default component colour palette
  (`ComponentColors`) from the tokens comes with the components (phase 4), colours stored in rooms stay as they are;
  `theme-color` per world/mode in the browser chrome (phase 3, with the settings).

## Phases

0. **Workspace + public-repo hygiene** (branch `nuxt-migration`): gitleaks scan, move the Angular code to `legacy/`,
   pnpm workspace + catalogs, Nx 24 with the Nuxt plugin, CLAUDE.md, CONTRIBUTING.md, LICENSE,
   scaffold `apps/app`, `apps/website`, `packages/fhem`, `packages/ui`, PR CI workflow. *Done.* History scan clean
   (3 false positives in an old bundled `sqlite3.c`, listed in `.gitleaksignore`). The FHEM websocket Perl modules
   moved from `00_Websocket/` to `fhem/websocket/`. `.env.example` comes with the first variable (phase 7).
1. **`@org/fhem` + connection spike**: types copied from `libs/types`, both protocols, batching, failover/reconnect,
   `set`/`setReading`, shared-config sync, demo backend. Vitest against a fake socket.
   Check both delivery paths (hosted wss, FHEM bundle) against a real FHEM.
   *Package done* (`FhemClient`, `protocols`, `parseSharedConfig`/`writeSharedConfig`, `createDemoSocket`; 35 tests).
   Fixed on the way: multi-device FHEMWEB frames went to the first line's device, websocket subscriptions weren't
   anchored (`Licht` also got `Licht_Bad`), `;` in `set` values wasn't escaped (broke shared configs with CSS),
   devices without attributes were ignored on the websocket module, failover never went back to the first profile,
   empty readings became `NaN`. Changed: `getDevice` returns the device even if the asked reading is missing (the
   component decides), new readings from updates are added, requests made while offline wait for the connection.
   *Real FHEM checked* (see "Reaching FHEM"): both connection types fetch devices (one request, ~150 ms), answer
   unknown devices with null at once, and deliver live updates; the old app's shared config in the `fhemnative`
   dummy parses (3 rooms, v4.3.8). Read-only: no commands were sent to real devices, so `set` is only covered by
   tests. Found and fixed: STATE no longer invents a `state` reading on devices that have none (HTTPMOD).
2. **Design system** (can run alongside 1): directions, choice, tokens and assets in `packages/ui`. *Done*, see
   "New design".
3. **App shell**: PWA manifest/SW, FHEM bundle build target, i18n, color mode + custom colors, connection profiles
   with "test connection", settings, storage, import/export (file, QR show + scan), release notes.
   *Done* except QR, which moves to phase 5 (the old app only exported single components as QR, in the editor):
   - `useSettings` / `useRooms` / `useFhem` (apps/app/app/composables): the old settings with their old shapes in
     localStorage under `fhemnative.*` (the FHEM bundle shares storage with every FHEMWEB page); one `FhemClient`
     for the app; the shared config is read and applied live. Writing it back comes with the editor (phase 5).
   - Pages: room view (header, dock, rooms sheet; components render in phase 4), settings (profiles with test,
     mode, colour world, language, messages, editing, grid, shared config, export/import, release notes).
   - Export/import in `@org/fhem` (`createExport`, `parseExport`, `exportFileName`), tested with a 4.3.8 file.
   - Release notes: `apps/app/release-notes/<version>.<de|en>.md`, shown once per new version (not on first start).
   - FHEM bundle: `nx run app:build:fhem` (FHEM_BUNDLE=1 → `.output-fhem/public`), base `/fhem/fhemnative/`, hash
     router, no service worker; without a profile it connects to the FHEM that serves it. Checked with a server that
     mimics FHEMWEB (MIME table, no folder index): fonts load as `text/woff2`, hash routes survive reloads, and it
     connects to the real FHEM and loads the shared config. Assumes FHEMWEB's default `webname` (`fhem`).
   - Checked in the browser against the real FHEM: profile test, connect, shared config (3 rooms), room switching,
     import of an old-format file. Read-only: nothing was written to FHEM.
   - Room groups (`useRoomAsGroup`) are listed flat until the room editor (phase 5). Basic-auth passwords sit in
     localStorage as in the old app.
4. **Room rendering (read-only)**: rooms, sidebar, groups, absolute-positioned grid, nested containers.
   *Done* in the new layer `@org/rooms`, shared by the app and the website (MIGRATION.md target tree):
   - `definitions/`: the old `_settings`, copied as they were (defaults, minimum sizes, editor groups). Stored rooms
     keep only inputs that differ from these defaults; `resolveInputs` fills them back in. Colour defaults are now ''
     (= the theme), so rooms that never chose a colour follow the colour world; colours a room set stay.
   - `RoomCanvas` / `FhemComponent`: places stored components in percent of the room or container box (the old
     layout) and loads the component file named like the stored name (`Color Picker` → `ColorPicker.vue`).
   - The host hands in the FHEM client (`provideConnection`) and room switching (`provideRoomNavigation`; Button
     Menu stores the target room's name); components use `useFhemDevice` (fetch, live updates, release) and show
     `FhemState` while loading, offline, or when device/reading are missing.
   - All 28 components ported in the new design (four parallel batches): Switch, Label, Icon, Box, Line, Image,
     IFrame, Html, Table, Clock, Button, Button Multistate, Button Menu, Slider, Select, Input, Time Picker,
     Thermostat, Circle Slider, Color Picker, Circle Menu, Weather (Proplanta), Box Container, Popup, Picker,
     Swiper, Tabs, Grouper. Old radius default 5 = the design's 26px (`corners`).
   - Icons: the old app's 161 icons (Ionicons, FontAwesome 5, MDI, KNX UF as own collection) mapped to Iconify and
     bundled, so rooms show them offline (FHEM bundle on a LAN).
   - Checked: the real rooms from the shared config render (read-only, no command sent to the real FHEM); every
     interactive component was operated against the demo FHEM (switch, multistate, thermostat by keyboard, room
     switching, popup with nested table, colour picker sheet).
   - Known differences: Html/IFrame render config/FHEM content unsanitised as before; Clock shows local time (old:
     Europe/Berlin); Image's local upload and the old fallback images moved to the editor / became icons; the
     thermostat's tube look and wave animation became the dial; Input's old command favourites aren't migrated.
5. **Editor**: component creator, settings forms (driven by the existing `_settings` definitions), move/resize/snap,
   multi-select, context menu, group/ungroup, z-order, undo/redo, copy/paste, hotkeys, room CRUD.
   *Done*, in `@org/rooms` so the website demo edits too:
   - `useEditor()` holds a draft of the host's rooms (`provideEditor({ rooms, grid, save })`); undo/redo are JSON
     snapshots, cancel drops the draft, done calls `save` once. The app stores the rooms and, with a shared config,
     writes them to FHEM (`writeSharedConfig`); incoming shared config is ignored while editing. The demo keeps them
     until reload.
   - Edit mode: tap selects (Ctrl/Cmd/Shift adds), drag moves the selection, the corner handle resizes, all in grid
     steps (gridSize/10 %, as before). A container's own controls (tabs, popup button) work once it is selected;
     a group moves as one. A tap on a container's empty inside targets it for new and pasted components.
   - Toolbar (`EditorToolbar`), right-click menu (`EditorContextMenu`) and shortcuts (Ctrl/Cmd Z/Y/A/C/V/D/G,
     Delete, Escape, arrows).
   - Sheets: component catalogue and settings form (old categories, labels and info texts ported to
     `components.*.json`; colours any CSS colour or '' for the theme; Image local upload as the old
     `url(data:…)`), room sheet (name, icon, group in the old `groupRooms [{ID,name}]` format, delete), details
     with QR code and file export, import from file, QR picture or camera. QR and file hold the old
     `{type: 'Components', versionCode, data}` export, so codes work both ways with the old app.
   - Device help in the settings form (new; `deviceFields` in `utils/componentForm.ts` maps input key → kind): a
     device browser by FHEM room (`FhemClient.listDevices`, one `jsonlist2 .*` / websocket `list`, not subscribed),
     reading suggestions with values, and chips for get values and set commands. The set list comes with every
     device listing (jsonlist2 `PossibleSets`, the websocket module's `sets`; `parseSets`), so no `set <dev> ?`.
   - New dependencies (catalog `qr`): `uqr` (drawing) and `barcode-detector` (scanning where the browser has no
     `BarcodeDetector`). Its fallback loads ZXing wasm from jsdelivr at scan time, so camera scanning needs internet
     on Safari/Firefox.
   - Known differences: new components start at their minimum size top left, as before; one level of room groups;
     imported Html/IFrame components render unsanitised, as before.
6. **Sandbox/demo mode** on the demo backend. *Done*: `@org/rooms` `utils/demo.ts` has demo devices (lamps,
   dimmer, RGB, thermostat, AV, fan, timer, sensor, a 4-day Proplanta forecast) and two demo rooms using nearly every
   component; the website's `/demo` runs them against `createDemoSocket` in the browser, editor included.
   - The app's demo mode (`useDemoMode`, session storage): components get a demo client and the real one rests,
     `useRooms` serves the demo rooms (in memory until reload), the editor edits those and never writes the shared
     config. Own rooms and profiles stay untouched. Entered from the empty start page ("Demo ausprobieren") or
     `app.fhemnative.de/sandbox` (for the website's link, phase 8); left with the banner on start and settings.
7. **Accounts + subscriptions**: Supabase dev project, `infra/` + `tools/sb.sh`, auth, `subscriptions` table,
   the three Stripe functions, `useEntitlement`, account page (subscribe, manage, sign out). Stripe test mode on dev.
   The first paid feature comes after launch, once chosen. *Done on dev*:
   - Decided: sign-in by email code (6 digits, no password, no link); at launch only **Supporter** (monthly or
     yearly, prices by Stripe lookup keys `supporter_month` / `supporter_year`); a separate Stripe account for
     FhemNative; the dev Supabase project is created by hand (`infra/README.md` lists every step).
   - Built: `supabase/` (config with the code mail, migration `customers` + `subscriptions` with read-own RLS),
     Edge Functions `stripe-checkout`, `stripe-portal`, `stripe-webhook` (only writer, re-reads each subscription
     from Stripe; a plain-http page such as the FHEM bundle on a LAN returns to the hosted app's account page),
     `infra/environments.json` + `env.sh`, `tools/sb.sh`, `.env.example`s, the Supabase CLI in the tooling catalog.
   - App: `useSupabase` (null without config, so every account feature hides), `useAccount` (email code),
     `useSubscriptions` / `useEntitlement` (plan → features in `utils/entitlements.ts`; last answer cached per user
     until the period end, so offline keeps working), `/account` (code sign-in, status, checkout monthly/yearly,
     portal, sign-out) and the "Konto" row in settings.
   - Cancel page (§ 312k BGB): `/cancel` ("Verträge hier kündigen" in settings and on `/account`), works signed
     out; Edge Function `cancel-contract` (no JWT check) ends the subscriptions of the given email in Stripe
     (ordinary; extraordinary and odd cases go to review), stores each one in `cancellations` and mails the
     confirmation through SendGrid, with a note to Slap Apps. Checkout asks for consent to `/agb-fhemnative`.
   - Dev project `fhemnative-dev` (`ihysbgievdbggkxhelpe`, Frankfurt): migrations pushed, the four functions deployed
     and starting (503 until the Stripe secrets are set), tables closed to anonymous reads.
   - Dev is complete: SendGrid SMTP and the code mail, Stripe sandbox "FhemNative Sandbox" (product, both prices,
     portal, webhook) and all function secrets. Tested end to end on 2026-12-09: code sign-in, checkout with the test
     card, webhook → Supporter badge and status, portal, cancel at period end → "gekündigt" in the app.
   - Stripe live (account "FhemNative") has product, prices, portal and the German tax registration; its keys and
     webhook come with Supabase prod in phase 9.
8. **Website**: new design, landing, docs and guides (YAML → Markdown pages), component reference from the
   `_settings` definitions, pricing, links to the legal pages on slap-apps.de and to `app.fhemnative.de/cancel`
   ("Verträge hier kündigen") in the footer, FHEM install instructions, link to the app sandbox. *Done*:
   - Decided: docs as Markdown with Nuxt Content (`@nuxt/content`, Node's own SQLite while building), rendered with
     Nuxt UI's docs components (sidebar, table of contents, search on ⌘K, previous/next); German and English
     (`content/de|en/docs/`, one collection per language, English under `/en`); the landing page's hero runs the
     demo live in a phone frame. The old docs were rewritten for the new app, not converted: getting started,
     connection (FHEMWEB, websocket module, wss behind a reverse proxy, VPN), install in FHEM, rooms and editor
     with the shortcuts, settings, shared config, sharing and backup, moving from the old app, Supporter,
     troubleshooting, and a new developer guide (workspace, how a component is built, adding one step by step) in
     place of the Angular one.
   - Built: header and footer (legal links to slap-apps.de, cancel page, GitHub), landing (hero with the demo,
     features, the two ways to run the app, pricing with Supporter 1,99 €/19,99 €, moving from the old app),
     `/components` + `/components/<name>` generated from the definitions and `components.<locale>.json` (live
     examples from the demo's components room, every setting with its default, choices and dependencies), `/demo`
     (the shared `DemoRooms` component), OG image (`design/og.html` → `public/og.png` with headless Chrome).
     Everything prerenders: 152 routes, search works from the static files.
   - Prices on the website are written in the locale files: keep them in step with the Stripe prices. The install
     command (`controls_fhemnative.txt`) works once phase 9 publishes the bundle.
9. **Release pipeline + launch**: Supabase prod, Stripe live, Cloudflare Pages production, the release workflow,
   first `pnpm release`, move `fhemnative.de` off Firebase, release note telling store users how to export and
   import, last iOS update + App Store text telling subscribers to cancel and move, then delete `legacy/`,
   the Firebase workflows and the Firebase project. *In progress*:
   - Built: `.github/workflows/deploy-supabase.yml` (main → dev, release → prod), `pnpm release`
     (`tools/release.sh`: fast-forward only, refuses an already tagged version or missing release notes),
     `.github/workflows/release.yml` (tag `v<version>`, GitHub release with the notes and the FHEM bundle as a zip;
     stops without prod's public Supabase values), `tools/fhem-bundle.mjs` (the website's build,
     `pnpm build:prd:website`, publishes the bundle under `/fhem/` with `controls_fhemnative.txt` in the format of
     FHEM's own update file), forwards of the old site's addresses (`apps/website/public/_redirects`), the 5.0.0
     release notes; `infra/README.md` as a short reference (release, where things are configured).
   - Waiting for the accounts: Supabase prod project (SMTP, secrets), Stripe live webhook, the two Cloudflare Pages
     projects, GitHub environments and variables.
   - Launch: first `pnpm release` (5.0.0); move `fhemnative.de` from Firebase to the website project (delete
     Firebase's records for the apex and `www`, keep the mail records, add the custom domains in Pages); check the
     FHEM update command, the app and the old links; last iOS update and App Store text (to app.fhemnative.de,
     cancel in the iPhone's settings, nothing about paying elsewhere); then delete `legacy/` and Firebase.
10. **First paid feature** (after launch, once chosen; the relay is the lead candidate).

The `main` part of the pipeline (PR CI, previews, dev deploys) is set up in phase 0 and grows with each phase;
phase 9 adds `release`.

## Dropped on purpose

Electron desktop, Capacitor/native plugins, cordova-plugin-purchase, unused deps (Firebase SDK, recaptcha,
cookie service, haptics, keyboard, screen orientation), the docs "config converter" for pre-v4 configs
(unless still needed), the Cypress e2e apps.

## Decided

- iOS app stays live for now; subscribers are told to cancel and move to app.fhemnative.de.
- License owner is Slap Apps (agreement with FHEM in place); MIT stays.
- Subscriptions: a Supporter plan (like today's 1.99 €/month) and a Plus plan for paid features.

## Open questions

- Prices of Supporter and Plus, monthly/yearly; does Plus include Supporter?
- First paid feature: relay (lead candidate), cloud sync or push notifications.
- Relay, if chosen: end-to-end encrypted or not.
