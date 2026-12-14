# Truck Route Weather assessment checks

Run the backend commands from backend with the environment described in the README. Tests replace external providers. A dummy TomTom key works for tests.

```sh
coverage run --branch --source=trips --omit="*/tests/*" -m pytest
coverage report -m
ruff check .
ruff format --check .
```

From frontend, run npm ci, npm run check, npm test and npm run build.

| PDF requirement | Automated checks |
|---|---|
| Origin, destination, departure and cargo | test_views.py exercises request validation, dates, coordinates and load limits. test_tomtom.py verifies search and truck parameters. |
| Three alternatives | test_tomtom.py covers provider responses and fallback. test_services.py verifies three-route selection. assessment.test.tsx checks one, two and three alternatives. |
| ETA at 10, 25 and 50 mi | test_routes.py and test_services.py cover short roads, exact multiples, partial tails, route indices, timestamps and weather lookup order. test_open_meteo.py checks hourly selection. |
| Sustained wind | test_risk.py checks 25, 35, 45 and 55 mph immediately below, at and above each threshold, including gusts. |
| Rain and snow | test_risk.py checks 0.10, 0.25, 0.50, 1.00 in/hr rain and 0.5, 1, 2, 3 in/hr snow on both sides and at equality. Shared boundaries use the higher level. Exactly 1.00 rain and 3 snow stay Severe. |
| Cargo rules | test_risk.py combines nine wind readings with eight cargo values including 30,000 and 40,000 lb and one pound either side. test_views.py checks route and overlay agreement. |
| Recommendation | test_ranking.py covers Severe, High, weighted average, time, ties and all blocked. Blocked alternatives remain inspectable without a recommendation. |
| Map and summary | geo.test.ts checks map calculations. assessment.test.tsx checks rendered summaries, risk text, recommendation versus selection and checkpoint details. |
| Corridor and slider | test_heatmap.py covers corridor geometry and cell budget. test_views.py checks all 49 timestamps, starting at minute 45, plus risk levels for each cell. assessment.test.tsx checks slider endpoints, interior frames and failure display. |

## Rule audit · December 13, 2026

403 backend and 67 frontend tests passed. The backend coverage run exercised 889 statements and 256 branches in trips. The production frontend build passed with a size warning for the map bundle.

| Scenario | Expected result | Test |
|---|---|---|
| Omit origin, destination, departure or load separately | 400 response identifies the missing field | test_required_trip_fields |
| All 125 combinations of five wind, rain and snow bands at 30,000 lb | Highest band wins | test_mixed_weather_uses_worst_band |
| Each of 12 boundaries at −0.001, exactly, and +0.001 | Wind changes at 25, 35, 45 and 55 mph. Rain changes at 0.10, 0.25, 0.50 and above 1.00 in/hr. Snow changes at 0.5, 1, 2 and above 3 in/hr. | test_checkpoint_thresholds |
| Wind from 34.99 to 55.01 mph at eight loads | Strict load cutoffs apply above 40,000 and 30,000 lb. At 55 mph all loads are blocked. | test_wind_and_cargo_intersections |
| Rain and snow boundaries, heavy loads and mixed hazards | Checkpoint, stretch, miles, eligibility and all 49 overlay values agree | test_route_and_corridor_agree |
| Storm at mile 50 one hour after departure on three 100-mile trips taking 2, 3 and 4 hours | Only the fastest truck hits the storm. The 3-hour route wins at 10, 25 and 50 mi spacing. | test_midpoint_storm_changes_winner_at_truck_eta |
| Changing weather starting 45 minutes past the hour | Every cell retains the correct order through hour 48 | test_changing_forecast_preserves_hour_order |
| Two cells with opposite forecasts, fractional hours, endpoint and visibility toggle | Correct polygons, hourly properties, layer order and slider lookup | WeatherLayer.test.tsx |

The frontend layer tests inspect the data and styling passed to MapLibre through a test double. Rendering speed on a device and live provider availability require separate checks.

## Manual browser checks

On December 13, 2026 the local frontend used the hosted API. Seattle to Spokane at 10 mi returned three options. Route 3 was recommended. Selecting Route 2, moving to hour 48 and switching from dark to light preserved both selection and time. Play restarted from zero. Reload retained the saved preference. Checked a 1366 px desktop map and a 320 px mobile layout.

## Limits

The backend report measures executed statements and branches in trips, excluding tests. It does not measure frontend coverage, external data accuracy, frame rate or every possible provider response. The hosted API runs a separate build. A live check of this backend still requires a server-side TomTom key. Three roads depend on availability. The repository, deployment and 5–10 minute Loom are separate submission checks.

## Live risk audit · December 13, 2026

These historical route numbers reflect provider order. The current API ranks all alternatives before assigning route numbers.

I tested the hosted API with three requests at whole-hour departures, then checked the results against the local scoring and heatmap code. Each trip returned three alternatives.

| Trip | Departure UTC | Cargo lb | Interval | Checkpoints across routes | Cells × 49 hours | Winner |
|---|---|---:|---:|---:|---:|---|
| Seattle to Spokane | 23:00 | 30,000 | 10 mi | 99 | 144 × 49 | Route 1 |
| Buffalo to Cleveland | 20:00 | 41,000 | 25 mi | 39 | 50 × 49 | Route 1 |
| Cheyenne to Salt Lake City | 19:00 | 40,001 | 50 mi | 36 | 88 × 49 | Route 3 |

For each reported checkpoint I independently classified sustained wind, rain, snow and cargo, checked the worse endpoint for every stretch, summed miles by level and recomputed weighted risk and ranking. All 174 checkpoint levels and three winners agreed. This used the checkpoint readings returned by the hosted service. It did not independently validate TomTom road geometry or traffic estimates.

For the corridor I fetched all 282 cell locations from [Open-Meteo](https://open-meteo.com/) in six batches. I checked units and timestamps, combined rain and showers, and used the following hour's precipitation total with each hourly wind value. I compared an independent implementation of the assessment thresholds, the hosted grid and a local replay using the refreshed forecasts. All 13,818 cell-hour ratings agreed. The weather data were transformed into risk levels under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Seattle had High risk in part of the corridor at departure, while the first two roads had only Low risk at their checkpoint ETAs. Route 1 was quicker. Buffalo had three Low options. Cheyenne's fastest road had 150 Moderate miles, including wind of 31.2 and 27 mph at miles 100 and 150. Route 3 was quicker than the other all-Low option. A separate browser run using city search also chose Route 3. The coordinates and driving times differed slightly from the direct API test.

These live routes did not include Severe or No Travel checkpoint readings. Automated fixtures cover those rules. The overlay samples a wider, coarser grid than the road. It provides context at the selected hour, while the recommendation uses the truck's ETA at each checkpoint. Actual forecasts and traffic can change between runs.
