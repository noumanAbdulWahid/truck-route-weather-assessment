import { afterEach, describe, expect, it, vi } from 'vitest';

import { ApiError, fetchHeatmap, planTrip, searchPlaces } from '@/lib/api';
import type { TripPlanRequestDTO } from '@/types/dto/trips';

const trip: TripPlanRequestDTO = {
    origin: { latitude: 39.74, longitude: -104.99 },
    destination: { latitude: 41.88, longitude: -87.63 },
    departure: '2026-12-10T12:00:00Z',
    load_lbs: 30_000,
    every_miles: 25,
};

function answer(status: number, body: unknown, headers = {}) {
    vi.stubGlobal(
        'fetch',
        vi.fn(() => Promise.resolve(Response.json(body, { status, headers }))),
    );
}

async function errorFrom(promise: Promise<unknown>): Promise<ApiError> {
    try {
        await promise;
    } catch (error) {
        if (error instanceof ApiError) {
            return error;
        }
        throw error;
    }
    throw new Error('Expected the request to fail');
}

afterEach(() => {
    vi.unstubAllGlobals();
});

describe('planTrip', () => {
    it('returns routes the page can read', async () => {
        const common = {
            level: 'low',
            reasons: [],
            wind_mph: 0,
            gust_mph: 0,
            rain_in_per_hour: 0,
            snow_in_per_hour: 0,
        };
        const arrival = '2026-12-11T04:00:00Z';
        const body = {
            routes: [
                {
                    recommended: true,
                    travel_advised: true,
                    recommendation_reason: 'Only route',
                    duration_seconds: 57600,
                    arrival,
                    distance_miles: 1006,
                    average_risk: 0,
                    miles_by_level: {
                        low: 1006,
                        moderate: 0,
                        high: 0,
                        severe: 0,
                        no_travel: 0,
                    },
                    path: [
                        [-104.99, 39.74],
                        [-87.63, 41.88],
                    ],
                    checkpoints: [
                        {
                            ...common,
                            ...trip.origin,
                            arrival: trip.departure,
                            miles_from_start: 0,
                        },
                        {
                            ...common,
                            ...trip.destination,
                            arrival,
                            miles_from_start: 1006,
                        },
                    ],
                    stretches: [
                        { first_point: 0, last_point: 1, level: 'low' },
                    ],
                },
            ],
        };
        const request = { ...trip, load_lbs: 32000 };
        answer(200, body);
        for (let i = 0; i < 2; i++)
            await expect(
                planTrip(request, new AbortController().signal),
            ).resolves.toEqual(body);
        expect(fetch).toHaveBeenCalledTimes(1);
        await planTrip(
            { ...request, every_miles: 10 },
            new AbortController().signal,
        );
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('refuses an answer in an unexpected shape', async () => {
        answer(200, { routes: [{ distance_miles: '1006' }] });
        const error = await errorFrom(
            planTrip(trip, new AbortController().signal),
        );
        expect(error.message).toMatch(/cannot read/);
    });

    it('keeps field errors so the form can mark each field', async () => {
        answer(400, { load_lbs: ['Ensure this value is less than 45000.'] });
        const error = await errorFrom(
            planTrip(trip, new AbortController().signal),
        );
        expect(error.status).toBe(400);
        expect(error.message).toBe('Please fix the highlighted fields.');
        expect(error.fieldErrors.load_lbs).toEqual([
            'Ensure this value is less than 45000.',
        ]);
    });

    it('reads the detail and Retry-After of a busy service', async () => {
        answer(
            503,
            { detail: 'The weather service is busy. Try again in a minute.' },
            { 'Retry-After': '60' },
        );
        const error = await errorFrom(
            planTrip(trip, new AbortController().signal),
        );
        expect(error.status).toBe(503);
        expect(error.message).toBe(
            'The weather service is busy. Try again in a minute.',
        );
        expect(error.retryAfterSeconds).toBe(60);
    });

    it('explains a server that cannot be reached', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(() => Promise.reject(new TypeError('Failed to fetch'))),
        );
        const error = await errorFrom(
            planTrip(trip, new AbortController().signal),
        );
        expect(error.status).toBe(0);
        expect(error.message).toMatch(/Could not reach the server/);
    });
});

describe('fetchHeatmap', () => {
    it('gives a plain message when a proxy answers with HTML', async () => {
        vi.stubGlobal(
            'fetch',
            vi.fn(() =>
                Promise.resolve(
                    new Response('<h1>Bad gateway</h1>', { status: 502 }),
                ),
            ),
        );
        const error = await errorFrom(
            fetchHeatmap(
                { routes: [], departure: trip.departure, load_lbs: 30_000 },
                new AbortController().signal,
            ),
        );
        expect(error.message).toBe('Something went wrong. Try again.');
    });
});

it('shares normalized searches across inputs and skips malformed results', async () => {
    const signal = new AbortController().signal;
    answer(200, { places: [{ name: 'New York' }] });
    await expect(searchPlaces('new york', signal)).rejects.toThrow(ApiError);
    answer(200, {
        places: [{ name: 'New York', latitude: 40.7, longitude: -74 }],
    });
    const first = await searchPlaces(' New   York ', signal);
    expect(await searchPlaces('new york', signal)).toEqual(first);
    expect(fetch).toHaveBeenCalledTimes(1);
});

it('reuses only complete forecasts for the same corridor and load', async () => {
    const request = {
        routes: [{ checkpoints: [trip.origin, trip.destination] }],
        departure: trip.departure,
        load_lbs: 35000,
    };
    const hours = Array.from({ length: 49 }, (_, i) =>
        new Date(Date.parse(trip.departure) + i * 3600000).toISOString(),
    );
    const overlay = {
        hours,
        latitude_step: 1,
        longitude_step: 1,
        cells: [{ ...trip.origin, risk_by_hour: hours.map(() => 1) }],
    };
    const signal = new AbortController().signal;
    answer(200, { ...overlay, hours: hours.slice(1) });
    await expect(fetchHeatmap(request, signal)).rejects.toThrow(ApiError);
    answer(200, overlay);
    await fetchHeatmap(request, signal);
    await fetchHeatmap(request, signal);
    expect(fetch).toHaveBeenCalledTimes(1);
    await fetchHeatmap({ ...request, load_lbs: 41000 }, signal);
    expect(fetch).toHaveBeenCalledTimes(2);
});
