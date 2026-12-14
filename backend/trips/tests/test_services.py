from datetime import UTC, datetime, timedelta

import pytest

from trips.exceptions import NoRouteFound
from trips.risk import RiskLevel, Weather
from trips.routes import Location, Route, RoutePoint
from trips.services import TripPlanner

ORIGIN = Location(40.0, -90.0)
DESTINATION = Location(41.0, -90.0)
DEPARTURE = datetime(2026, 12, 10, 8, 0, tzinfo=UTC)
CALM = Weather(wind_mph=5, rain_in_per_hour=0, snow_in_per_hour=0)
STORM = Weather(wind_mph=50, rain_in_per_hour=0, snow_in_per_hour=0)


def straight_route(miles, hours, longitude=-90.0):
    return Route(
        [
            RoutePoint(40.0, longitude, 0, 0),
            RoutePoint(41.0, longitude, miles, hours * 3600),
        ]
    )


class FakeRouting:
    def __init__(self, routes):
        self.routes = routes

    def truck_routes(self, origin, destination, departure, load_lbs):
        return self.routes


# Storms sit on the -90 longitude road at latitudes listed in `storm_latitudes`.
class FakeWeather:
    def __init__(self, storm_latitudes=()):
        self.storm_latitudes = storm_latitudes
        self.calls = []

    def weather_at(self, stops):
        self.calls.append(stops)
        results = []
        for location, arrival in stops:
            stormy = round(location.latitude, 2) in self.storm_latitudes
            on_storm_road = location.longitude == -90.0
            results.append(STORM if stormy and on_storm_road else CALM)
        return results


def plan(routes, weather, every_miles=25, load_lbs=20_000):
    planner = TripPlanner(FakeRouting(routes), weather)
    return planner.plan(ORIGIN, DESTINATION, DEPARTURE, load_lbs, every_miles)


def test_weather_for_all_routes_is_fetched_once():
    weather = FakeWeather()
    plan([straight_route(100, 2), straight_route(110, 2, longitude=-89.0)], weather)
    assert len(weather.calls) == 1
    assert len(weather.calls[0]) == 5 + 6


def test_checkpoint_arrival_is_departure_plus_driving_time():
    [route] = plan([straight_route(100, 2)], FakeWeather())
    arrivals = [checkpoint.arrival for checkpoint in route.checkpoints]
    assert arrivals[0] == DEPARTURE
    assert arrivals[2] == DEPARTURE + timedelta(hours=1)
    assert route.arrival == DEPARTURE + timedelta(hours=2)


def test_a_stretch_takes_the_worse_of_its_two_ends():
    # Checkpoints at 0, 25, 50, 75, 100 miles; the storm is at the 25-mile one.
    [route] = plan([straight_route(100, 2)], FakeWeather(storm_latitudes={40.25}))
    assert route.risk.miles_at(RiskLevel.SEVERE) == pytest.approx(50)
    assert route.risk.miles_at(RiskLevel.LOW) == pytest.approx(50)


def test_the_calmer_route_is_recommended_even_when_slower():
    stormy_but_fast = straight_route(100, 2)
    calm_but_slow = straight_route(120, 3, longitude=-89.0)
    planned = plan([stormy_but_fast, calm_but_slow], FakeWeather(storm_latitudes={40.5}))
    assert [route.recommended for route in planned] == [True, False]


def test_each_stretch_points_at_its_checkpoints_in_the_path():
    [route] = plan([straight_route(100, 2)], FakeWeather())
    for stretch, start, end in zip(route.stretches, route.checkpoints, route.checkpoints[1:]):
        first = route.path[stretch.first_point]
        last = route.path[stretch.last_point]
        assert first.miles_from_start == start.miles_from_start
        assert last.miles_from_start == end.miles_from_start


def test_checkpoint_reasons_explain_the_risk():
    [route] = plan([straight_route(100, 2)], FakeWeather(storm_latitudes={40.5}))
    middle = route.checkpoints[2]
    assert middle.risk.level == RiskLevel.SEVERE
    assert middle.risk.reasons == ("Wind 50 mph",)


def test_no_routes_means_no_route_found():
    with pytest.raises(NoRouteFound):
        plan([], FakeWeather())


@pytest.mark.parametrize("spacing", [10, 25, 50])
@pytest.mark.parametrize("distance", [7, 100, 107])
def test_three_route_sampling_and_weather_times(spacing, distance):
    weather = FakeWeather()
    roads = [straight_route(distance, hours, -90 + i) for i, hours in enumerate([3, 1, 2])]
    result = plan(roads, weather, every_miles=spacing)
    assert [r.recommended for r in result] == [True, False, False]
    expected = [*range(0, distance, spacing), distance]
    lookups = []
    assert [r.risk.duration_seconds for r in result] == [3600, 7200, 10800]
    # Provider lookups still follow the input order.
    for i, (road, r) in enumerate(zip(roads, [result[2], result[0], result[1]])):
        assert [c.miles_from_start for c in r.checkpoints] == pytest.approx(expected)
        assert r.risk.total_miles == pytest.approx(distance)
        for mile, c in zip(expected, r.checkpoints):
            eta = DEPARTURE + timedelta(seconds=road.duration_seconds * mile / distance)
            assert c.arrival == eta
            assert c.location.longitude == -90 + i
            lookups.append((c.location, eta))
        for stretch, start, end in zip(r.stretches, r.checkpoints, r.checkpoints[1:]):
            assert r.path[stretch.first_point].miles_from_start == start.miles_from_start
            assert r.path[stretch.last_point].miles_from_start == end.miles_from_start
    assert weather.calls == [lookups]


@pytest.mark.parametrize("spacing", [10, 25, 50])
def test_midpoint_storm_changes_winner_at_truck_eta(spacing):
    class PassingStorm:
        def weather_at(self, stops):
            return [
                STORM if loc.latitude == 40.5 and eta == DEPARTURE + timedelta(hours=1) else CALM
                for loc, eta in stops
            ]

    roads = [straight_route(100, hours) for hours in (2, 3, 4)]
    results = plan(roads, PassingStorm(), every_miles=spacing)
    assert [r.recommended for r in results] == [True, False, False]
    assert results[2].risk.miles_at(RiskLevel.SEVERE) == pytest.approx(2 * spacing)
    assert results[0].risk.average_risk == results[1].risk.average_risk == 0
