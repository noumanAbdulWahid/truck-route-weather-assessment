import lookup from '@photostructure/tz-lookup';
import type { LocationRequestDTO } from '@/types/dto/trips';

export function originZone(point: LocationRequestDTO) {
    return lookup(point.latitude, point.longitude);
}

export const hourMs = 3600000;
export const horizon = 13 * 24 * hourMs;
export function timeAtHour(hours: string[], hour: number) {
    return new Date(Date.parse(hours[0]) + hour * hourMs);
}

const clocks = new Map<string, Intl.DateTimeFormat>();
export function wallTime(instant: number, zone: string) {
    let clock = clocks.get(zone);
    if (!clock) {
        clock = new Intl.DateTimeFormat('en-US', {
            timeZone: zone,
            year: 'numeric',
            month: '2-digit',
            day: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
            hourCycle: 'h23',
        });
        clocks.set(zone, clock);
    }
    const p = Object.fromEntries(
        clock.formatToParts(instant).map((part) => [part.type, part.value]),
    );
    return p.year + '-' + p.month + '-' + p.day + 'T' + p.hour + ':' + p.minute;
}

// Check both offsets around a clock change. A skipped minute has no
// matching instant and a repeated minute gives two distinct choices.
export function departureOptions(wall: string, zone: string) {
    const nominal = Date.parse(wall + 'Z');
    if (!Number.isFinite(nominal)) return [];
    const candidates = new Set<number>();
    for (const sample of [nominal - 24 * hourMs, nominal + 24 * hourMs]) {
        const offset = Date.parse(wallTime(sample, zone) + 'Z') - sample;
        const instant = nominal - offset;
        if (wallTime(instant, zone) === wall) candidates.add(instant);
    }
    return [...candidates].sort((a, b) => a - b);
}
export function zoneLabel(zone: string, instant: number) {
    return new Intl.DateTimeFormat('en-US', {
        timeZone: zone,
        timeZoneName: 'short',
    })
        .formatToParts(instant)
        .find((part) => part.type === 'timeZoneName')?.value;
}

// Older API responses can start on the previous whole hour.
export function forecastFrame(
    hours: string[],
    departure: string,
    hour: number,
) {
    const elapsed =
        Date.parse(departure) - Date.parse(hours[0]) + hour * hourMs;
    return Math.max(
        0,
        Math.min(hours.length - 1, Math.floor(elapsed / hourMs)),
    );
}
