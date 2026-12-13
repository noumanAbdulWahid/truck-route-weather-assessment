import { describe, expect, it } from 'vitest';

import {
    formatDateTime,
    formatDuration,
    formatMiles,
    formatWind,
} from '@/lib/format';

describe('formatDuration', () => {
    it('shows minutes alone under an hour', () => {
        expect(formatDuration(45 * 60)).toBe('45 min');
    });

    it('shows hours and minutes, rounded to the minute', () => {
        expect(formatDuration(90 * 60 + 29)).toBe('1 h 30 min');
    });
});

describe('formatWind', () => {
    it('keeps one decimal so 54.6 mph does not read as the 55 mph No Travel line', () => {
        expect(formatWind(54.64)).toBe('54.6 mph');
    });
});

describe('formatMiles', () => {
    it('rounds to whole miles with thousands separators', () => {
        expect(formatMiles(1338.6)).toBe(`${(1339).toLocaleString()} mi`);
    });
});

it('rounds arrival to the same minute as the displayed drive time', () => {
    expect(formatDuration(9 * 3600 + 17 * 60 + 45)).toBe('9 h 18 min');
    expect(formatDateTime('2026-12-14T04:17:45Z', 'America/Denver')).toContain(
        '9:18 PM',
    );
});
