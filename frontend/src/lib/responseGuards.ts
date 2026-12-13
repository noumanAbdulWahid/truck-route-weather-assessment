import type {
    HeatmapResponseDTO,
    TripPlanResponseDTO,
    PlaceSearchResponseDTO,
} from '@/types/dto/trips';
import { RISK_LEVELS } from './risk';

export function isObject(v: unknown): v is Record<string, unknown> {
    return typeof v === 'object' && v !== null && !Array.isArray(v);
}
function list(v: unknown): v is unknown[] {
    return Array.isArray(v);
}
function finite(v: unknown): v is number {
    return typeof v === 'number' && Number.isFinite(v);
}
function timestamp(v: unknown) {
    return typeof v === 'string' && Number.isFinite(Date.parse(v));
}
function location(v: Record<string, unknown>) {
    return (
        finite(v.latitude) &&
        Math.abs(v.latitude) <= 90 &&
        finite(v.longitude) &&
        Math.abs(v.longitude) <= 180
    );
}
function risk(v: unknown) {
    return RISK_LEVELS.some((level) => level === v);
}
export function isPlaceSearchResponse(v: unknown): v is PlaceSearchResponseDTO {
    return (
        isObject(v) &&
        list(v.places) &&
        v.places.every(
            (p) => isObject(p) && typeof p.name === 'string' && location(p),
        )
    );
}
function checkpoint(c: unknown) {
    return (
        isObject(c) &&
        location(c) &&
        timestamp(c.arrival) &&
        risk(c.level) &&
        list(c.reasons) &&
        c.reasons.every((reason) => typeof reason === 'string') &&
        [
            c.miles_from_start,
            c.wind_mph,
            c.gust_mph,
            c.rain_in_per_hour,
            c.snow_in_per_hour,
        ].every(finite)
    );
}
function route(r: unknown) {
    if (!isObject(r)) return false;
    const { path, miles_by_level: miles } = r;
    return (
        typeof r.recommended === 'boolean' &&
        typeof r.travel_advised === 'boolean' &&
        (r.recommendation_reason === null ||
            typeof r.recommendation_reason === 'string') &&
        finite(r.duration_seconds) &&
        finite(r.distance_miles) &&
        finite(r.average_risk) &&
        timestamp(r.arrival) &&
        isObject(miles) &&
        RISK_LEVELS.every((level) => finite(miles[level])) &&
        list(path) &&
        path.length >= 2 &&
        path.every((p) => list(p) && p.length === 2 && p.every(finite)) &&
        list(r.checkpoints) &&
        r.checkpoints.length >= 2 &&
        r.checkpoints.every(checkpoint) &&
        list(r.stretches) &&
        r.stretches.length === r.checkpoints.length - 1 &&
        r.stretches.every(
            (s) =>
                isObject(s) &&
                risk(s.level) &&
                finite(s.first_point) &&
                finite(s.last_point) &&
                Number.isInteger(s.first_point) &&
                Number.isInteger(s.last_point) &&
                s.first_point >= 0 &&
                s.last_point >= s.first_point &&
                s.last_point < path.length,
        )
    );
}
export function isTripPlanResponse(v: unknown): v is TripPlanResponseDTO {
    return (
        isObject(v) &&
        list(v.routes) &&
        v.routes.length > 0 &&
        v.routes.length <= 3 &&
        v.routes.every(route)
    );
}
export function isHeatmapResponse(v: unknown): v is HeatmapResponseDTO {
    return (
        isObject(v) &&
        list(v.hours) &&
        v.hours.length === 49 &&
        v.hours.every(timestamp) &&
        finite(v.latitude_step) &&
        v.latitude_step > 0 &&
        finite(v.longitude_step) &&
        v.longitude_step > 0 &&
        list(v.cells) &&
        v.cells.length > 0 &&
        v.cells.every(
            (c) =>
                isObject(c) &&
                location(c) &&
                list(c.risk_by_hour) &&
                c.risk_by_hour.length === 49 &&
                c.risk_by_hour.every(
                    (n) => finite(n) && Number.isInteger(n) && n >= 0 && n <= 4,
                ),
        )
    );
}
