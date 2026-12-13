import { ChevronRight } from 'lucide-react';
import { TripTime } from './TripTime';
import { RouteCard } from './RouteCard';
import type { TripPlanResponseRouteDTO } from '@/types/dto/trips';

import { RISK_LABELS } from '@/lib/risk';
type Props = {
    routes: TripPlanResponseRouteDTO[];
    selectedIndex: number;
    onCheckpoint: (i: number) => void;
    onSelect: (i: number) => void;
    onPreview: (i: number | null) => void;
};
export function RouteList({
    routes,
    selectedIndex,
    onCheckpoint,
    onSelect,
    onPreview,
}: Props) {
    const fastest = Math.min(
        ...routes
            .filter((r) => r.travel_advised)
            .map((r) => r.duration_seconds),
    );
    return (
        <section aria-label="Routes" className="grid gap-2">
            {!routes.some((r) => r.travel_advised) && (
                <p className="notice">
                    No route recommended for this departure. Try another time.
                </p>
            )}
            {routes.length < 3 && (
                <p>Found {routes.length} of 3 requested routes.</p>
            )}
            {routes.map((route, i) => (
                <RouteCard
                    key={i}
                    route={route}
                    fastest={fastest}
                    index={i}
                    selected={i === selectedIndex}
                    onSelect={onSelect}
                    onPreview={onPreview}
                />
            ))}
            <details className="mt-1">
                <summary className="py-2 font-semibold text-ocean">
                    Route {selectedIndex + 1} checkpoints (
                    {routes[selectedIndex].checkpoints.length})
                </summary>
                {routes[selectedIndex].checkpoints.map((p, i) => (
                    <button
                        key={i}
                        onClick={() => onCheckpoint(i)}
                        className="flex w-full items-center justify-between gap-2 rounded-lg px-2 py-2 text-left hover:bg-mist"
                    >
                        <span>
                            <b>
                                Mile {p.miles_from_start} ·{' '}
                                {RISK_LABELS[p.level]}
                            </b>
                            <span className="block text-xs text-slate-600">
                                <TripTime iso={p.arrival} />
                            </span>
                        </span>
                        <ChevronRight size={16} className="text-ocean" />
                    </button>
                ))}
            </details>
        </section>
    );
}
