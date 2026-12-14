# Truck Route Weather

Compare up to three US truck routes using the forecast for when the truck reaches each checkpoint. A longer route can win if it avoids severe weather. Each recommendation shows the deciding factor and any extra driving time.

## Run locally

You'll need Docker with Compose and a [TomTom API key](https://developer.tomtom.com/). Open-Meteo supplies the forecast.

1. From the repository root, run `cp .env.example .env`.
2. In `.env`, set `TOMTOM_API_KEY` and replace `DJANGO_SECRET_KEY` with a random value. You can generate one with `openssl rand -hex 32`.
3. Run `docker compose up -d` and open [localhost:5174](http://localhost:5174). The first start installs dependencies. Use `docker compose logs -f` to check progress.

The Django API runs on port 8001. No database setup is needed. Run `docker compose down` to stop both services.

## Try a trip

Enter Cheyenne, WY and Salt Lake City, UT. Pick a future departure, set cargo to 40,001 lb and choose 25-mile checkpoints. Select **Find truck routes**. Results change with traffic and weather.

- **Route cards** appear in ranked order, with the recommended route first and blocked routes last. Each card shows driving time, distance, arrival and miles at risk. Select a card to inspect another route without changing the recommendation.
- **Checkpoints** show wind, rain, snow and the reason for each risk level. Sampling intervals are 10, 25 or 50 miles. All times use the origin's time zone.
- **Heatmap** shows conditions across the corridor at the selected hour, from departure through hour 48. The route line uses each checkpoint's arrival time, so its color can differ from the surrounding map.

## How the recommendation works

Each checkpoint takes the highest risk from sustained wind, rain, snow and cargo. Each stretch takes the worse of its two endpoints.

| Sustained wind | Cargo | Minimum risk |
| --- | --- | --- |
| 35 to under 45 mph | Over 40,000 lb | Severe |
| 45 to under 55 mph | Over 30,000 lb | No Travel |
| 55 mph or more | Any | No Travel |

A **No Travel** stretch rules out the entire route. If all options are blocked, the app recommends none. Otherwise, it compares Severe miles, then High miles, then distance-weighted average risk. Drive time breaks the remaining ties.

TomTom may return fewer than three routes. Missing weather data raises an error so a gap in the forecast cannot appear as low risk.

## Development and tests

The React and TypeScript UI lives in [frontend/src](frontend/src). The Django API, provider clients and [risk rules](backend/trips/risk.py) live in [backend/trips](backend/trips).

The browser reuses place searches for 30 minutes and identical plans and heatmaps for two minutes. Django caches locations for 24 hours, routes for 10 minutes and weather readings for 30 minutes per process.

Run these checks from the repository root after creating `.env`. The backend tests use simulated providers.

```sh
docker compose run --rm --no-deps backend sh -c "pip install -r requirements-dev.txt && ruff check . && ruff format --check . && pytest"
docker compose run --rm --no-deps frontend sh -c "npm ci && npm run check && npm test && npm run build"
```

[Assessment checks and verification limits](docs/assessment-checks.md) · [CI workflow](.github/workflows/checks.yml)

## Deployment

The [Dockerfile](Dockerfile) builds the frontend and serves it alongside Django using Gunicorn and WhiteNoise. Set `DJANGO_DEBUG=false`, configure `DJANGO_ALLOWED_HOSTS` for the deployment domain and supply both secrets through the host environment.

## Project background

Parts of the routing, provider and validation code, shared types and tests come from the earlier Truck Route Weather project.
