from collections.abc import Callable
from dataclasses import dataclass
from enum import IntEnum


class RiskLevel(IntEnum):
    LOW = 0
    MODERATE = 1
    HIGH = 2
    SEVERE = 3
    NO_TRAVEL = 4


@dataclass(frozen=True)
class Weather:
    wind_mph: float
    rain_in_per_hour: float
    snow_in_per_hour: float
    # Shown to the driver only: the brief's rules use sustained wind.
    gust_mph: float = 0.0


@dataclass(frozen=True)
class RiskAssessment:
    level: RiskLevel
    reasons: tuple[str, ...]


# A boundary value takes the higher level; the brief's top rain and snow bands are strict.


def wind_level(mph: float) -> RiskLevel:
    if mph >= 55:
        return RiskLevel.NO_TRAVEL
    if mph >= 45:
        return RiskLevel.SEVERE
    if mph >= 35:
        return RiskLevel.HIGH
    if mph >= 25:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def rain_level(inches_per_hour: float) -> RiskLevel:
    if inches_per_hour > 1.00:
        return RiskLevel.NO_TRAVEL
    if inches_per_hour >= 0.50:
        return RiskLevel.SEVERE
    if inches_per_hour >= 0.25:
        return RiskLevel.HIGH
    if inches_per_hour >= 0.10:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def snow_level(inches_per_hour: float) -> RiskLevel:
    if inches_per_hour > 3.0:
        return RiskLevel.NO_TRAVEL
    if inches_per_hour >= 2.0:
        return RiskLevel.SEVERE
    if inches_per_hour >= 1.0:
        return RiskLevel.HIGH
    if inches_per_hour >= 0.5:
        return RiskLevel.MODERATE
    return RiskLevel.LOW


def load_level(wind_mph: float, load_lbs: int) -> RiskLevel:
    if wind_mph >= 45 and load_lbs > 30_000:
        return RiskLevel.NO_TRAVEL
    if wind_mph >= 35 and load_lbs > 40_000:
        return RiskLevel.SEVERE
    return RiskLevel.LOW


def assess_risk(weather: Weather, load_lbs: int) -> RiskAssessment:
    wind = weather.wind_mph
    rain = weather.rain_in_per_hour
    snow = weather.snow_in_per_hour

    checks = [
        (f"Wind {round(wind, 1):g} mph", wind_level(wind)),
        (f"Rain {rain:.2f} in/hr", rain_level(rain)),
        (f"Snow {snow:.1f} in/hr", snow_level(snow)),
        (f"{load_lbs:,} lb load in {round(wind, 1):g} mph wind", load_level(wind, load_lbs)),
    ]

    worst = RiskLevel.LOW
    for _, level in checks:
        worst = max(worst, level)

    reasons = []
    if worst > RiskLevel.LOW:
        for description, level in checks:
            if level == worst:
                reasons.append(description)

    return RiskAssessment(level=worst, reasons=tuple(reasons))


@dataclass(frozen=True)
class RouteRisk:
    duration_seconds: int
    miles_by_level: dict[RiskLevel, float]

    def miles_at(self, level: RiskLevel) -> float:
        return self.miles_by_level.get(level, 0.0)

    @property
    def total_miles(self) -> float:
        return sum(self.miles_by_level.values())

    @property
    def travel_advised(self) -> bool:
        return self.miles_at(RiskLevel.NO_TRAVEL) == 0

    @property
    def average_risk(self) -> float:
        if self.total_miles == 0:
            return 0.0
        weighted_miles = 0.0
        for level, miles in self.miles_by_level.items():
            weighted_miles += level * miles
        return weighted_miles / self.total_miles


@dataclass(frozen=True)
class RankingStep:
    reason: str
    value: Callable[[RouteRisk], float]
    unit: str


def blocked(route: RouteRisk) -> float:
    if route.travel_advised:
        return 0
    return 1


def severe_miles(route: RouteRisk) -> float:
    return route.miles_at(RiskLevel.SEVERE) + route.miles_at(RiskLevel.NO_TRAVEL)


def high_miles(route: RouteRisk) -> float:
    return route.miles_at(RiskLevel.HIGH)


def average_risk(route: RouteRisk) -> float:
    return route.average_risk


def drive_seconds(route: RouteRisk) -> float:
    return route.duration_seconds


# Compare full precision before formatting the winning reason.
RANKING_STEPS = (
    RankingStep("Avoids weather where trucks shouldn't travel", blocked, ""),
    RankingStep("Fewest severe-weather miles", severe_miles, "miles"),
    RankingStep("Fewest high-risk miles", high_miles, "miles"),
    RankingStep("Lowest average weather risk", average_risk, "risk"),
    RankingStep("Same weather risk, shortest drive", drive_seconds, "seconds"),
)


@dataclass(frozen=True)
class Recommendation:
    route: RouteRisk | None
    reason: str
    order: list[int]


def score_route(segments: list[tuple[float, RiskLevel]], duration_seconds: int) -> RouteRisk:
    miles_by_level: dict[RiskLevel, float] = {}
    for miles, level in segments:
        miles_by_level[level] = miles_by_level.get(level, 0.0) + miles
    return RouteRisk(duration_seconds, miles_by_level)


def recommend(routes: list[RouteRisk]) -> Recommendation:
    # Rank before rounding or serializing. Reapply the same tie rules for each place.
    remaining = list(range(len(routes)))
    order = []
    reason = "The only truck route found"
    while len(remaining) > 1:
        winner, decision = _best_index(routes, remaining)
        if not order:
            reason = decision
        order.append(winner)
        remaining.remove(winner)
    order.extend(remaining)
    if not order or not routes[order[0]].travel_advised:
        return Recommendation(None, "No route recommended for this departure", order)
    return Recommendation(routes[order[0]], reason, order)


def _best_index(routes: list[RouteRisk], candidates: list[int]) -> tuple[int, str]:
    for step in RANKING_STEPS:
        values = {i: step.value(routes[i]) for i in candidates}
        best = min(values.values())
        candidates = [i for i, value in values.items() if value - best < 1e-9]
        if len(candidates) == 1:
            winner = candidates[0]
            runner_up = min(value for i, value in values.items() if i != winner)
            return winner, reason_text(step, best, runner_up)

    return candidates[0], "Same weather risk and drive time as another route"


def reason_text(step: RankingStep, best: float, runner_up: float) -> str:
    if step.unit == "":
        return step.reason
    left, right = describe(best, step.unit), describe(runner_up, step.unit)
    if left == right:
        return f"{step.reason} (difference of {runner_up - best:.3g} {step.unit})"
    return f"{step.reason} ({left} vs {right})"


def describe(value: float, unit: str) -> str:
    if unit == "miles":
        return f"{round(value, 1):g} mi"
    if unit == "risk":
        return f"{value:.2f}"
    minutes = round(value / 60)
    return f"{minutes // 60} h {minutes % 60} min"
