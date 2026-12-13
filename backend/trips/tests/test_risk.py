import pytest

from trips.risk import (
    RiskLevel,
    Weather,
    assess_risk,
    load_level,
    rain_level,
    snow_level,
    wind_level,
)

LOW = RiskLevel.LOW
MODERATE = RiskLevel.MODERATE
HIGH = RiskLevel.HIGH
SEVERE = RiskLevel.SEVERE
NO_TRAVEL = RiskLevel.NO_TRAVEL


@pytest.mark.parametrize(
    ("mph", "expected"),
    [
        (24.9, LOW),
        (25, MODERATE),
        (34.9, MODERATE),
        (35, HIGH),
        (44.9, HIGH),
        (45, SEVERE),
        (54.9, SEVERE),
        (55, NO_TRAVEL),
    ],
)
def test_wind_bands(mph, expected):
    assert wind_level(mph) == expected


@pytest.mark.parametrize(
    ("inches", "expected"),
    [
        (0.09, LOW),
        (0.10, MODERATE),
        (0.25, HIGH),
        (0.50, SEVERE),
        (1.00, SEVERE),
        (1.01, NO_TRAVEL),
    ],
)
def test_rain_bands(inches, expected):
    assert rain_level(inches) == expected


@pytest.mark.parametrize(
    ("inches", "expected"),
    [
        (0.4, LOW),
        (0.5, MODERATE),
        (1.0, HIGH),
        (2.0, SEVERE),
        (3.0, SEVERE),
        (3.1, NO_TRAVEL),
    ],
)
def test_snow_bands(inches, expected):
    assert snow_level(inches) == expected


@pytest.mark.parametrize(
    ("mph", "load_lbs", "expected"),
    [
        (50, 30_001, NO_TRAVEL),
        (50, 30_000, LOW),
        (40, 40_001, SEVERE),
        (40, 40_000, LOW),
        (30, 80_000, LOW),
    ],
)
def test_load_rules(mph, load_lbs, expected):
    assert load_level(mph, load_lbs) == expected


def test_strong_wind_stops_any_load():
    assert assess_risk(Weather(55, 0, 0), load_lbs=1_000).level == NO_TRAVEL


def test_heavy_load_raises_wind_risk():
    assert assess_risk(Weather(50, 0, 0), load_lbs=30_000).level == SEVERE
    assert assess_risk(Weather(50, 0, 0), load_lbs=30_001).level == NO_TRAVEL
    assert assess_risk(Weather(40, 0, 0), load_lbs=40_000).level == HIGH
    assert assess_risk(Weather(40, 0, 0), load_lbs=40_001).level == SEVERE


def test_worst_condition_wins():
    assessment = assess_risk(Weather(10, 0, 1.5), load_lbs=20_000)
    assert assessment.level == HIGH
    assert assessment.reasons == ("Snow 1.5 in/hr",)


def test_calm_weather_has_no_reasons():
    assessment = assess_risk(Weather(5, 0, 0), load_lbs=20_000)
    assert assessment.level == LOW
    assert assessment.reasons == ()


def test_reasons_list_every_factor_at_the_worst_level():
    assessment = assess_risk(Weather(50, 0.6, 0), load_lbs=20_000)
    assert assessment.level == SEVERE
    assert assessment.reasons == (
        "Wind 50 mph",
        "Rain 0.60 in/hr",
    )


def test_wind_just_under_a_threshold_is_not_rounded_up():
    assessment = assess_risk(Weather(54.6, 0, 0), load_lbs=20_000)
    assert assessment.level == SEVERE
    assert assessment.reasons == ("Wind 54.6 mph",)


@pytest.mark.parametrize(
    "field,boundary,below,at,above",
    [
        ("wind_mph", 25, LOW, MODERATE, MODERATE),
        ("wind_mph", 35, MODERATE, HIGH, HIGH),
        ("wind_mph", 45, HIGH, SEVERE, SEVERE),
        ("wind_mph", 55, SEVERE, NO_TRAVEL, NO_TRAVEL),
        ("rain_in_per_hour", 0.10, LOW, MODERATE, MODERATE),
        ("rain_in_per_hour", 0.25, MODERATE, HIGH, HIGH),
        ("rain_in_per_hour", 0.50, HIGH, SEVERE, SEVERE),
        ("rain_in_per_hour", 1, SEVERE, SEVERE, NO_TRAVEL),
        ("snow_in_per_hour", 0.5, LOW, MODERATE, MODERATE),
        ("snow_in_per_hour", 1, MODERATE, HIGH, HIGH),
        ("snow_in_per_hour", 2, HIGH, SEVERE, SEVERE),
        ("snow_in_per_hour", 3, SEVERE, SEVERE, NO_TRAVEL),
    ],
)
def test_checkpoint_thresholds(field, boundary, below, at, above):
    values = {"wind_mph": 0, "rain_in_per_hour": 0, "snow_in_per_hour": 0, "gust_mph": 65}
    for delta, expected in [(-0.001, below), (0, at), (0.001, above)]:
        values[field] = boundary + delta
        assert assess_risk(Weather(**values), 20_000).level == expected


@pytest.mark.parametrize("weight", [1, 29999, 30000, 30001, 39999, 40000, 40001, 45000])
@pytest.mark.parametrize("wind", [34.99, 35, 35.01, 44.99, 45, 45.01, 54.99, 55, 55.01])
def test_wind_and_cargo_intersections(wind, weight):
    if wind < 35:
        expected = MODERATE
    elif wind < 45:
        expected = HIGH if weight <= 40000 else SEVERE
    elif wind < 55:
        expected = SEVERE if weight <= 30000 else NO_TRAVEL
    else:
        expected = NO_TRAVEL
    assert assess_risk(Weather(wind, 0, 0), weight).level == expected


@pytest.mark.parametrize("wind", [0, 25, 35, 45, 55])
@pytest.mark.parametrize("rain", [0, 0.10, 0.25, 0.50, 1.01])
@pytest.mark.parametrize("snow", [0, 0.5, 1, 2, 3.01])
def test_mixed_weather_uses_worst_band(wind, rain, snow):
    wind_band = {0: LOW, 25: MODERATE, 35: HIGH, 45: SEVERE, 55: NO_TRAVEL}
    rain_band = {0: LOW, 0.10: MODERATE, 0.25: HIGH, 0.50: SEVERE, 1.01: NO_TRAVEL}
    snow_band = {0: LOW, 0.5: MODERATE, 1: HIGH, 2: SEVERE, 3.01: NO_TRAVEL}
    result = assess_risk(Weather(wind, rain, snow), 30000)
    assert result.level == max(wind_band[wind], rain_band[rain], snow_band[snow])
