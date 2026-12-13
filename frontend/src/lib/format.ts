export function formatDuration(seconds: number): string {
    const totalMinutes = Math.round(seconds / 60);
    const hours = Math.floor(totalMinutes / 60);
    const minutes = totalMinutes % 60;
    if (hours === 0) {
        return `${minutes} min`;
    }
    return `${hours} h ${minutes} min`;
}

export function formatMiles(miles: number): string {
    return `${Math.round(miles).toLocaleString()} mi`;
}

const clocks = new Map<string, Intl.DateTimeFormat>();
export function formatDateTime(
    isoText: string,
    timeZone = 'America/New_York',
): string {
    let clock = clocks.get(timeZone);
    if (!clock) {
        clock = new Intl.DateTimeFormat('en-US', {
            timeZone,
            weekday: 'short',
            hour: 'numeric',
            minute: '2-digit',
            timeZoneName: 'short',
        });
        clocks.set(timeZone, clock);
    }
    return clock.format(Math.round(Date.parse(isoText) / 60000) * 60000);
}

export function formatWind(mph: number): string {
    return `${Math.round(mph * 10) / 10} mph`;
}
