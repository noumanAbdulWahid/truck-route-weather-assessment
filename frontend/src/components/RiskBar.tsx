import { RISK_LABELS, RISK_COLORS, RISK_LEVELS } from '@/lib/risk';
import type { TripPlanResponseRouteDTO } from '@/types/dto/trips';
export function RiskBar({ route }: { route: TripPlanResponseRouteDTO }) {
    const levels = RISK_LEVELS.filter((l) => route.miles_by_level[l] > 0);
    const label = levels
        .map((l) => RISK_LABELS[l] + ' ' + route.miles_by_level[l] + ' mi')
        .join(', ');
    return (
        <span
            role="img"
            aria-label={label}
            title={label}
            className="my-1 flex h-2 gap-px overflow-hidden rounded-full"
        >
            {levels.map((l) => (
                <span
                    key={l}
                    className="min-w-px"
                    style={{
                        backgroundColor: RISK_COLORS[l],
                        flex: route.miles_by_level[l],
                    }}
                />
            ))}
        </span>
    );
}
