import { TripTime } from './TripTime';
import { BadgeCheck, Clock3, Route, TriangleAlert } from 'lucide-react';
import { formatDuration } from '@/lib/format';
import { riskSummary, riskRank, RISK_COLORS, RISK_LABELS } from '@/lib/risk';
import type { TripPlanResponseRouteDTO } from '@/types/dto/trips';
import { RiskBar } from './RiskBar';
type Props = {
    route: TripPlanResponseRouteDTO;
    fastest: number;
    index: number;
    selected: boolean;
    onSelect: (i: number) => void;
    onPreview: (i: number | null) => void;
};
export function RouteCard({
    route: r,
    fastest,
    index,
    selected,
    onSelect,
    onPreview,
}: Props) {
    const worst = r.checkpoints.reduce((a, b) =>
        riskRank(a.level) >= riskRank(b.level) ? a : b,
    );
    return (
        <button
            aria-pressed={selected}
            onClick={() => onSelect(index)}
            onMouseEnter={() => onPreview(index)}
            onMouseLeave={() => onPreview(null)}
            className="route-choice grid min-w-0 gap-2 rounded-xl border border-slate-300 p-3 text-left hover:border-ocean aria-pressed:border-ocean aria-pressed:bg-mist aria-pressed:ring-1 aria-pressed:ring-ocean"
        >
            <span className="flex min-h-6 flex-wrap items-center justify-between gap-1 text-base font-bold">
                Route {index + 1}
                {!r.travel_advised ? (
                    <span className="rounded-full bg-purple-900 px-2.5 py-1 text-xs text-white">
                        No Travel
                    </span>
                ) : (
                    r.recommended && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-ocean px-2 py-0.5 text-[11px] leading-4 font-semibold text-white">
                            <BadgeCheck size={13} aria-hidden /> Recommended
                        </span>
                    )
                )}
            </span>
            <span className="grid grid-cols-2 rounded-lg border border-slate-300/60 bg-white/40 px-2.5 py-2 text-xs [html[data-theme=dark]_&]:bg-black/10">
                <span>
                    <span className="flex items-center gap-1.5 font-medium text-slate-600">
                        <Route size={14} aria-hidden />
                        Distance
                    </span>
                    <strong className="mt-0.5 block text-base leading-tight">
                        {r.distance_miles.toLocaleString('en-US', {
                            maximumFractionDigits: 1,
                        })}{' '}
                        mi
                    </strong>
                </span>
                <span className="border-l border-slate-300/70 pl-2.5">
                    <span className="flex items-center gap-1.5 font-medium text-slate-600">
                        <Clock3 size={14} aria-hidden />
                        Drive time
                    </span>
                    <strong className="mt-0.5 block text-base leading-tight">
                        {formatDuration(r.duration_seconds)}
                    </strong>
                </span>
            </span>
            <span className="flex flex-wrap justify-between gap-1 text-xs">
                Estimated arrival{' '}
                <span className="font-semibold">
                    <TripTime iso={r.arrival} />
                </span>
            </span>
            <span className="grid gap-1 text-xs">
                <span className="flex items-center gap-1.5 font-semibold">
                    {riskRank(worst.level) >= riskRank('high') ? (
                        <TriangleAlert size={15} aria-hidden />
                    ) : (
                        <span
                            className="size-2 rounded-full"
                            style={{
                                backgroundColor: RISK_COLORS[worst.level],
                            }}
                        />
                    )}
                    {worst.level === 'low'
                        ? 'Low risk at every checkpoint'
                        : (worst.level === 'no_travel'
                              ? 'No Travel'
                              : RISK_LABELS[worst.level] + ' risk') +
                          ' at mile ' +
                          worst.miles_from_start}
                </span>
                {worst.level !== 'low' && worst.reasons.length > 0 && (
                    <span>{worst.reasons.join(' · ')}</span>
                )}
                <RiskBar route={r} />
                <span className="text-slate-600">{riskSummary(r)}</span>
            </span>
            {r.travel_advised && r.recommended && r.recommendation_reason && (
                <span className="grid gap-1 border-t border-slate-300 pt-2 text-xs leading-relaxed">
                    <strong className="text-ocean">Why this route?</strong>
                    <span className="font-medium">
                        {r.recommendation_reason}
                    </span>
                    {r.duration_seconds - fastest >= 60 && (
                        <span className="text-slate-600">
                            {formatDuration(r.duration_seconds - fastest)}{' '}
                            longer than the fastest available route
                        </span>
                    )}
                </span>
            )}
        </button>
    );
}
