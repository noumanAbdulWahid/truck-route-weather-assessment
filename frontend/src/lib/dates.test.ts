import { forecastFrame } from './dates';
import { it, expect } from 'vitest';
import { departureOptions, originZone, wallTime, zoneLabel } from './dates';
import { formatDateTime } from './format';
import { corridorPeaks } from './corridor';
it.each([
    [40.71, -74, 'EST', 14],
    [41.88, -87.63, 'CST', 15],
    [39.74, -104.99, 'MST', 16],
    [47.61, -122.33, 'PST', 17],
    [61.22, -149.9, 'AKST', 18],
    [21.31, -157.86, 'HST', 19],
] as const)(
    'anchors %s, %s to origin time',
    (latitude, longitude, label, hour) => {
        const z = originZone({ latitude, longitude });
        const utc = '2026-12-13T' + hour + ':45:00Z';
        expect(departureOptions('2026-12-13T09:45', z)).toEqual([
            Date.parse(utc),
        ]);
        expect(wallTime(Date.parse(utc), z)).toBe('2026-12-13T09:45');
        expect(formatDateTime(utc, z)).toContain('9:45 AM ' + label);
    },
);
it('rejects a skipped hour', () =>
    expect(departureOptions('2026-03-08T02:30', 'America/Chicago')).toEqual(
        [],
    ));
it('distinguishes both occurrences of the fall-back hour', () => {
    const zone = 'America/Chicago';
    const options = departureOptions('2026-11-01T01:30', zone);
    expect(options.map((t) => zoneLabel(zone, t))).toEqual(['CDT', 'CST']);
    expect(options[1] - options[0]).toBe(3600000);
});
it('keeps Phoenix on mountain standard time in July', () =>
    expect(
        zoneLabel(
            originZone({ latitude: 33.45, longitude: -112.07 }),
            Date.parse('2026-07-04T18:00Z'),
        ),
    ).toBe('MST'));
it('reports the worst cell for each hour without averaging categories', () => {
    const cells = [
        [0, 4, 0],
        [1, 0, 0],
    ].map((risk_by_hour) => ({ latitude: 40, longitude: -90, risk_by_hour }));
    expect(
        corridorPeaks({
            cells,
            hours: ['a', 'b', 'c'],
            latitude_step: 1,
            longitude_step: 1,
        }),
    ).toEqual(['moderate', 'no_travel', 'low']);
});
it('syncs the forecast to a trip that starts between hourly samples', () => {
    const hours = Array.from({ length: 49 }, (_, i) =>
        new Date(Date.UTC(2026, 11, 14, 15 + i)).toISOString(),
    );
    const trip = '2026-12-14T15:45Z';
    expect(forecastFrame(hours, trip, 0)).toBe(0);
    expect(forecastFrame(hours, trip, 0.25)).toBe(1);
    expect(forecastFrame(hours, trip, 48)).toBe(48);
});
