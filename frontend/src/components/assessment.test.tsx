import { checkpointPoints } from '@/lib/checkpoints';
import { createTimeline } from '@/lib/timeline';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, it, expect } from 'vitest';
import { RouteList } from './RouteList';
import { ForecastPanel } from './ForecastPanel';
import { RISK_LEVELS, RISK_LABELS } from '@/lib/risk';
import { formatDateTime } from '@/lib/format';
import type { RiskLevelDTO, TripPlanResponseRouteDTO } from '@/types/dto/trips';

const start = '2026-12-13T21:45:00Z';
const hours = Array.from({ length: 49 }, (_, i) =>
    new Date(Date.parse(start) + i * 3600000).toISOString(),
);
function route(level: RiskLevelDTO): TripPlanResponseRouteDTO {
    const miles = { low: 0, moderate: 0, high: 0, severe: 0, no_travel: 0 };
    miles[level] = 25;
    return {
        recommended: level === 'low',
        recommendation_reason:
            level === 'low' ? 'Fewest severe-weather miles' : null,
        travel_advised: level !== 'no_travel',
        distance_miles: 25,
        duration_seconds: 3600,
        arrival: hours[1],
        average_risk: RISK_LEVELS.indexOf(level),
        miles_by_level: miles,
        path: [
            [-90, 40],
            [-90, 41],
        ],
        stretches: [{ first_point: 0, last_point: 1, level }],
        checkpoints: [0, 1].map((i) => ({
            latitude: 40 + i,
            longitude: -90,
            miles_from_start: i * 25,
            arrival: hours[i],
            level,
            reasons: [],
            wind_mph: [5, 25, 35, 45, 55][RISK_LEVELS.indexOf(level)],
            gust_mph: 0,
            rain_in_per_hour: 0,
            snow_in_per_hour: 0,
        })),
    };
}
function comparison(routes: TripPlanResponseRouteDTO[], selected = 0) {
    return renderToStaticMarkup(
        <RouteList
            onCheckpoint={() => {}}
            routes={routes}
            selectedIndex={selected}
            onSelect={() => {}}
            onPreview={() => {}}
        />,
    );
}
describe('Route comparison', () => {
    it.each(RISK_LEVELS)(
        'labels %s miles without relying on color',
        (level) => {
            const html = comparison([route(level)]);
            expect(html).toContain(
                'aria-label="' + RISK_LABELS[level] + ' 25 mi"',
            );
            expect(html).toContain(formatDateTime(hours[1]));
            expect(html).toContain('Found 1 of 3');
        },
    );
    it('shows precise mileage, timing and a single explanation alongside severe conditions', () => {
        const severe = route('severe');
        severe.checkpoints[0].reasons = ['Wind 45 mph'];
        const html = comparison([
            { ...route('low'), distance_miles: 1234.56 },
            severe,
        ]);
        for (const label of [
            'Distance',
            '1,234.6 mi',
            'Drive time',
            '1 h 0 min',
            'Estimated arrival',
            'Severe risk at mile 0',
            'Wind 45 mph',
            'Severe 25 mi',
            'Low risk at every checkpoint',
        ])
            expect(html).toContain(label);
        expect(html.match(/Why this route/g)).toHaveLength(1);
    });
    it('keeps recommendation distinct from selection', () => {
        const html = comparison(
            [route('low'), route('high'), route('severe')],
            1,
        );
        expect(html.match(/Recommended/g)).toHaveLength(1);
        expect(html).toContain('Route 2 checkpoints');
        expect(html).toContain('Fewest severe-weather miles');
        expect(html).not.toContain('of 3 requested');
    });
    it('never reports blocked miles as severe or recommends a blocked route', () => {
        const html = comparison([route('no_travel'), route('no_travel')]);
        expect(html).toContain('No Travel 25 mi · Severe 0 mi');
        expect(html).not.toContain('Recommended');
        expect(html).toContain('No route recommended');
    });
});
describe('Forecast controls', () => {
    it.each([0, 1, 24, 47, 48])('shows the exact time at +%i hours', (hour) => {
        const html = renderToStaticMarkup(
            <ForecastPanel
                timeline={createTimeline(hour)}

                error={null}
                isLoading={false}
                heatmap={{
                    hours,
                    latitude_step: 0.25,
                    longitude_step: 0.25,
                    cells: [],
                }}
            />,
        );
        expect(html).toContain(formatDateTime(hours[hour]));
        expect(html).toContain('max="48"');
        expect(html).toContain('value="' + hour + '"');
        for (const level of RISK_LEVELS)
            expect(html).toContain(RISK_LABELS[level]);
    });
    it('explains missing forecast and hides playback', () => {
        const html = renderToStaticMarkup(
            <ForecastPanel
                timeline={createTimeline()}

                error="Forecast unavailable"
                isLoading={false}
                heatmap={null}
            />,
        );
        expect(html).toContain('Forecast unavailable');
        expect(html).not.toContain('type="range"');
    });
});

it('keeps checkpoint indices local to each alternative even on shared roads', () => {
    const points = checkpointPoints([
        route('low'),
        route('moderate'),
        route('severe'),
    ]);
    expect(
        points.features.map((f) => [
            f.properties?.routeIndex,
            f.properties?.index,
        ]),
    ).toEqual([
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
        [2, 0],
        [2, 1],
    ]);
});
it('supports reverse seeks without updating detached controls', () => {
    const timeline = createTimeline();
    const positions: number[] = [];
    const unsubscribe = timeline.subscribe(() =>
        positions.push(timeline.read()),
    );
    for (const t of [0.001, 1.75, 1.75, 0.25, 48]) timeline.seek(t);
    unsubscribe();
    timeline.seek(0);
    expect(positions).toEqual([0.001, 1.75, 0.25, 48]);
    expect(timeline.read()).toBe(0);
});

it('explains a slower winner without counting a blocked shortcut', () => {
    const quick = { ...route('moderate'), duration_seconds: 24936 };
    const winner = { ...route('low'), duration_seconds: 34194 };
    const html = comparison([route('no_travel'), quick, winner], 2);
    expect(html).toContain(
        '2 h 34 min longer than the fastest available route',
    );
});
