import type {
    TripPlanResponseCheckpointDTO,
    TripPlanResponseRouteDTO,
} from '@/types/dto/trips';

export function boundsOfRoutes(
    routes: TripPlanResponseRouteDTO[],
): [[number, number], [number, number]] {
    let south = Infinity;
    let west = Infinity;
    let north = -Infinity;
    let east = -Infinity;
    for (const route of routes) {
        for (const [longitude, latitude] of route.path) {
            west = Math.min(west, longitude);
            east = Math.max(east, longitude);
            south = Math.min(south, latitude);
            north = Math.max(north, latitude);
        }
    }
    return [
        [west, south],
        [east, north],
    ];
}

// Precompute the time at each road vertex from the checkpoint ETAs.
export function prepareTrack(route: TripPlanResponseRouteDTO) {
    const { path, stretches, checkpoints } = route;
    const times = new Float64Array(path.length);
    const arrivals = checkpoints.map((c) => Date.parse(c.arrival));
    for (const [index, stretch] of stretches.entries()) {
        const { first_point: first, last_point: last } = stretch;
        const scale = Math.cos((path[first][1] * Math.PI) / 180);
        let length = 0;
        for (let i = first + 1; i <= last; i++) {
            const [x, y] = path[i],
                [px, py] = path[i - 1];
            length += Math.hypot((x - px) * scale, y - py);
            times[i] = length;
        }
        times[first] = arrivals[index];
        for (let i = first + 1; i < last; i++) {
            times[i] =
                arrivals[index] +
                (arrivals[index + 1] - arrivals[index]) *
                    (length ? times[i] / length : 0);
        }
        times[last] = arrivals[index + 1];
    }
    return (target: number): [number, number] | null => {
        if (!stretches.length) return null;
        let lo = stretches[0].first_point,
            hi = stretches[stretches.length - 1].last_point;
        if (target <= times[lo]) return path[lo];
        if (target >= times[hi]) return path[hi];
        while (hi - lo > 1) {
            const mid = Math.floor((hi + lo) / 2);
            if (times[mid] <= target) lo = mid;
            else hi = mid;
        }
        const fraction = (target - times[lo]) / (times[hi] - times[lo]);
        const [x, y] = path[lo],
            [nextX, nextY] = path[hi];
        return [x + (nextX - x) * fraction, y + (nextY - y) * fraction];
    };
}

export function labelledCheckpoints(
    route: TripPlanResponseRouteDTO,
    count: number,
): TripPlanResponseCheckpointDTO[] {
    const checkpoints = route.checkpoints;
    const last = checkpoints.length - 1;
    const step = Math.max(1, Math.ceil(last / count));

    const labelled = [];
    for (let index = step; index < last; index += step) {
        labelled.push(checkpoints[index]);
    }
    labelled.push(checkpoints[last]);
    return labelled;
}
