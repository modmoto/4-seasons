# FourSeasons

Design, decisions and open points: [docs/design.md](docs/design.md). Running and release: [README.md](README.md).

## Working style (requested by the user)

- Talk to the user in German, short and concise, no AI fluff. Routes, code, comments
  and domain terms in code are in English. UI texts (also catalog names and error messages) and the design doc are in German.
- Never write a real address or garden coordinates into the repo.
- Few comments in code: only a short comment above a type or function whose name does not say enough, none inside
  function bodies unless the reason cannot be seen from the code.
- Strict DDD + hexagonal: logic only in domain/application, UI replaceable, UI without its own logic.
- Desktop app (wide screen, at least tablet): check UI changes at desktop and tablet width only. Phones do not matter.
- Record decisions and open work in the design doc (section "Offene Punkte").

## Architecture

- `Domain`: business rules, no dependencies. Also runs in the browser.
- `Application`: use cases and ports (`Ports/`), depends on `Domain`.
- `Adapters.*`: implement or drive the ports. `Rest` serves the API and hosts the Blazor WebAssembly app, `Sync` runs
  the Hangfire jobs, `Mcp` offers tools to AI assistants, `Mongo` stores data and jobs. Each external system gets its own adapter project.
- `Web`: Blazor WebAssembly PWA, depends on `Contracts` and `Domain` only.
- This repo is public: no addresses, coordinates or garden data in code, tests, docs or commit messages.
- `Contracts`: DTOs shared by API and app.

## Configuration and secrets

- Settings in `appsettings.json`, overridden by env vars (`Section__Key`). Every new variable also goes into
  `docker-compose.yml`: settings into `deploy/test.env` and `deploy/prod.env`, secrets into the variable groups
  `four-seasons-test`/`four-seasons-prod` and as `export` into `deploy/deploy-stage.yml`.
- Local secrets in user secrets, on servers env vars. Never print, log or commit them.

## Pitfalls

- Mac: `/usr/local/share/dotnet` must come first in the PATH (otherwise `~/.dotnet/dotnet`).
- `wwwroot/index.html` loads `_framework/blazor.webassembly.js` without a fingerprint placeholder – otherwise the
  published PWA hangs on "Loading".
- The service worker only works in the publish build.
- Signing in needs the client at the identity provider, also for `http://localhost:5100`.
- Endpoints that need a sign-in must be listed in `BearerWhenSignedIn.NeedsSignIn`, so a dead provider shows as
  "no connection" instead of "no access".
- Hangfire.Mongo needs `CheckQueuedJobsStrategy.TailNotificationsCollection` (standalone mongod without a replica set).
- A new project must be added to the `Dockerfile` (`COPY` of its csproj) and to the solution file.
- UI checks without touching local data: run with `Mongo__Database=fourseasons_uitest`.
