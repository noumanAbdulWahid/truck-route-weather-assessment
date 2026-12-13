import { useMemo, useSyncExternalStore } from 'react';
import { Marker } from 'react-map-gl/maplibre';
import { Truck } from 'lucide-react';
import type { prepareTrack } from '@/lib/geo';
import { hourMs } from '@/lib/dates';
import type { Timeline } from '@/lib/timeline';
import type { TripPlanResponseRouteDTO } from '@/types/dto/trips';

export function TruckMarker({
    route,
    track,
    timeline,
}: {
    route: TripPlanResponseRouteDTO;
    track: ReturnType<typeof prepareTrack>;
    timeline: Timeline;
}) {
    const [start, end] = useMemo(
        () => [
            Date.parse(route.checkpoints[0].arrival),
            Date.parse(route.arrival),
        ],
        [route],
    );
    const read = () => Math.min(end, start + timeline.read() * hourMs);
    const instant = useSyncExternalStore(timeline.subscribe, read);
    const position = track(instant);
    if (!position) return null;
    return (
        <Marker
            subpixelPositioning
            style={{ pointerEvents: 'none', zIndex: 2 }}
            longitude={position[0]}
            latitude={position[1]}
        >
            <div
                title="Estimated truck position"
                className="grid size-7 place-items-center rounded-full border-2 border-white bg-amber-400 text-ink shadow-md"
            >
                <Truck size={17} strokeWidth={2.5} />
            </div>
        </Marker>
    );
}
