# FourSeasons

Garden planner: enter an address, edit the plot, plant, walk through it in 3D and see what blooms when.
Design: [docs/design.md](docs/design.md). Cadastre and aerial photos © LGL, www.lgl-bw.de (dl-de/by-2-0);
address search © OpenStreetMap contributors; three.js (MIT, see `src/FourSeasons.Web/wwwroot/lib/three/LICENSE`).

Textures in `src/FourSeasons.Web/wwwroot/textures` (all CC0, shrunk to 512 px):
[Grass004](https://ambientcg.com/view?id=Grass004) from ambientCG; from Poly Haven
[gravel_floor_02](https://polyhaven.com/a/gravel_floor_02), [rectangular_paving](https://polyhaven.com/a/rectangular_paving),
[patio_tiles](https://polyhaven.com/a/patio_tiles), [cobblestone_floor_08](https://polyhaven.com/a/cobblestone_floor_08),
[weathered_brown_planks](https://polyhaven.com/a/weathered_brown_planks), [wood_chips](https://polyhaven.com/a/wood_chips),
[brown_mud_03](https://polyhaven.com/a/brown_mud_03), [sand_01](https://polyhaven.com/a/sand_01),
[white_rough_plaster](https://polyhaven.com/a/white_rough_plaster), [clay_roof_tiles_02](https://polyhaven.com/a/clay_roof_tiles_02),
[grey_roof_tiles_02](https://polyhaven.com/a/grey_roof_tiles_02), [asphalt_02](https://polyhaven.com/a/asphalt_02).
Plants use leaves [LeafSet002](https://ambientcg.com/view?id=LeafSet002), [LeafSet004](https://ambientcg.com/view?id=LeafSet004),
[LeafSet011](https://ambientcg.com/view?id=LeafSet011), [LeafSet016](https://ambientcg.com/view?id=LeafSet016),
[LeafSet018](https://ambientcg.com/view?id=LeafSet018) and [LeafSet019](https://ambientcg.com/view?id=LeafSet019) (ambientCG),
the fir twigs of [fir_tree_01](https://polyhaven.com/a/fir_tree_01) and the bark
[bark_brown_02](https://polyhaven.com/a/bark_brown_02) (Poly Haven).

Models in `wwwroot/models` (CC0, Poly Haven):
[painted_wooden_chair_01](https://polyhaven.com/a/painted_wooden_chair_01),
[painted_wooden_table](https://polyhaven.com/a/painted_wooden_table),
[painted_wooden_sofa](https://polyhaven.com/a/painted_wooden_sofa), [barrel_03](https://polyhaven.com/a/barrel_03).

## Run locally

Requirements: .NET 11.0 SDK, MongoDB on `localhost:27017`.

App and API (http://localhost:5100):

```bash
dotnet run --project src/FourSeasons.Adapters.Rest --launch-profile http
```

Sync process (http://localhost:5101, jobs at `/hangfire`):

```bash
dotnet run --project src/FourSeasons.Adapters.Sync --launch-profile http
```

Tests:

```bash
dotnet test
```

In Rider: use the shared run configs from `.run/`.

`Auth:Open` (env `Auth__Open`, `AUTH_OPEN` in `deploy/*.env`) switches the sign-in off: every visitor shares the same
gardens. Off on Test and Prod; handy for local work.

```bash
Auth__Open=true dotnet run --project src/FourSeasons.Adapters.Rest --launch-profile http
```

## Sign-in

OpenID Connect with `modmoto/IdentityServer`; the app is a public client (`four-seasons`, code flow with PKCE), no secret
anywhere.

| Setting (env: `Auth__…`) | Default |
|---|---|
| `Auth:Authority` | `https://identity.modmoto.dev`; in Development `https://test.identity.modmoto.dev` |
| `Auth:ClientId` | `four-seasons` |
| `Auth:Audience` | `four-seasons-api` |

The provider needs the client with the redirect URIs `{app}/authentication/login-callback` and
`{app}/authentication/logout-callback` (local: `http://localhost:5100`). Only users with `premium-four-seasons` or `admin-four-seasons` see gardens. Admins carry the role `admin-four-seasons` and
get `/admin` (sync, job dashboard).

## PWA

The service worker only caches in the published build. Test offline:

```bash
dotnet publish src/FourSeasons.Adapters.Rest -c Release -o artifacts/app
```

```bash
dotnet artifacts/app/FourSeasons.Adapters.Rest.dll --contentRoot artifacts/app --urls http://localhost:5100
```

Open the page once, stop the server, reload.

## Release (Azure DevOps)

One Docker image for the app (port 80) and the sync process. The sync only listens inside the container (`SYNC_URLS`).

```bash
docker build -t four-seasons .
```

Everything runs in one pipeline (`azure-pipelines.yml`): `build/build-stage.yml` tests and pushes `modmoto/four-seasons`
to Docker Hub (service connection `official-docker-modmoto`), `deploy/deploy-stage.yml` copies `docker-compose.yml`
and the env file to `/usr/local/release-compose/four-seasons/Test|Prod` and starts it (service connection
`HetziPrivate`). Deploys run for `main` only; Prod waits for the approval on the environment `four-seasons-prod`.

1. New pipeline → GitHub → this repo → "Existing Azure Pipelines YAML file" → `/azure-pipelines.yml`.
2. Settings per stage are in `deploy/test.env` and `deploy/prod.env`. Secrets are in the variable groups
   `four-seasons-test` and `four-seasons-prod`:

| Secret | Value |
|---|---|
| `DB_SECRET` | letters and digits only; password of `admin`, applied on the first start only |

3. Domain (https://4seasons.modmoto.dev, test https://test.4seasons.modmoto.dev) and database backup: repo `modmoto/host-bootstrap`.
4. Sign-in: client `four-seasons` in the repo `modmoto/IdentityServer`; give users `premium-four-seasons` or `admin-four-seasons` in the
   admin UI of each stage (`/admin` of the identity provider).
