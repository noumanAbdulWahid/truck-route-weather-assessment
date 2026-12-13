import { expect, it } from 'vitest';
import { calendarMonth } from './calendar';
it.each([
    ['2026-12-13', 0, '2026-12-01', 31, 2],
    ['2026-12-31', 1, '2027-01-01', 31, 5],
    ['2027-01-01', -1, '2026-12-01', 31, 2],
    ['2028-02-10', 0, '2028-02-01', 29, 2],
    ['2026-02-10', 0, '2026-02-01', 28, 0],
    ['2026-08-01', 0, '2026-08-01', 31, 6],
] as const)(
    'renders the entire month for %s offset %i',
    (day, offset, first, count, weekday) => {
        const month = calendarMonth(day, offset);
        expect(month.first).toBe(first);
        expect(month.cells[weekday]).toBe(first);
        expect(month.cells.filter(Boolean)).toHaveLength(count);
        expect(month.cells[weekday + count - 1]).toBe(
            first.slice(0, 8) + count,
        );
        expect(month.cells.length % 7).toBe(0);
    },
);
