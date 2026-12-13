// Calendar cells represent civil dates. UTC arithmetic avoids DST shifts.
export function calendarMonth(selected: string, offset: number) {
    const [year, month] = selected.split('-').map(Number);
    const first = new Date(Date.UTC(year, month - 1 + offset, 1));
    const last = new Date(Date.UTC(year, month + offset, 0));
    const leading = first.getUTCDay();
    const size = Math.ceil((leading + last.getUTCDate()) / 7) * 7;
    const cells = Array.from({ length: size }, (_, i) => {
        const n = i - leading + 1;
        if (n < 1 || n > last.getUTCDate()) return null;
        return new Date(Date.UTC(year, month - 1 + offset, n))
            .toISOString()
            .slice(0, 10);
    });
    return { first: first.toISOString().slice(0, 10), cells };
}
