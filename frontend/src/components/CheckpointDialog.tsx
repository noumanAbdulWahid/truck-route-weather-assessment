import { Dialog } from '@base-ui/react/dialog';
import {
    ArrowLeft,
    ArrowRight,
    Clock3,
    CloudRain,
    Snowflake,
    Wind,
    WindArrowDown,
    X,
} from 'lucide-react';
import { TripTime } from './TripTime';
import { RISK_COLORS, RISK_LABELS } from '@/lib/risk';
import type { TripPlanResponseRouteDTO } from '@/types/dto/trips';

type Props = {
    route: TripPlanResponseRouteDTO;
    routeNumber: number;
    index: number;
    load: number;
    onChange: (index: number | null) => void;
};

export function CheckpointDialog({
    route,
    routeNumber,
    index,
    load,
    onChange,
}: Props) {
    const point = route.checkpoints[index];
    const total = route.checkpoints.length;
    const label = RISK_LABELS[point.level];
    const title =
        index === 0
            ? 'Departure'
            : index === total - 1
              ? 'Destination'
              : 'Mile ' + point.miles_from_start.toLocaleString('en-US');
    const readings = [
        {
            Icon: Wind,
            name: 'Sustained wind',
            value: point.wind_mph,
            unit: 'mph',
        },
        {
            Icon: WindArrowDown,
            name: 'Wind gusts',
            value: point.gust_mph,
            unit: 'mph',
        },
        {
            Icon: CloudRain,
            name: 'Rain',
            value: point.rain_in_per_hour,
            unit: 'in/hr',
        },
        {
            Icon: Snowflake,
            name: 'Snow',
            value: point.snow_in_per_hour,
            unit: 'in/hr',
        },
    ];
    return (
        <Dialog.Root
            open
            onOpenChange={(open) => {
                if (!open) onChange(null);
            }}
        >
            <Dialog.Portal>
                <Dialog.Backdrop className="fixed inset-0 z-50 bg-slate-950/45 backdrop-blur-[2px]" />
                <Dialog.Popup className="flyout fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-1.5rem)] w-[min(27rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto p-0">
                    <div className="flex items-center justify-between border-b border-slate-300 px-5 py-2">
                        <p
                            className="text-xs font-semibold text-slate-600"
                            aria-live="polite"
                        >
                            Route {routeNumber} · Checkpoint {index + 1} of{' '}
                            {total}
                        </p>
                        <Dialog.Close
                            aria-label="Close checkpoint"
                            className="month-control"
                        >
                            <X size={18} />
                        </Dialog.Close>
                    </div>
                    <div className="grid gap-4 p-5">
                        <div>
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <Dialog.Title className="text-2xl font-bold tracking-tight">
                                    {title}
                                </Dialog.Title>
                                <span className="flex items-center gap-2 rounded-full border border-slate-300 px-3 py-1 text-xs font-bold">
                                    <span
                                        className="size-2.5 rounded-full"
                                        style={{
                                            backgroundColor:
                                                RISK_COLORS[point.level],
                                        }}
                                    />
                                    {point.level === 'no_travel'
                                        ? label
                                        : label + ' risk'}
                                </span>
                            </div>
                            <Dialog.Description className="mt-1 flex flex-wrap items-center gap-1.5 text-sm text-slate-600">
                                <Clock3 size={15} />
                                {index === 0 ? 'Leaves' : 'ETA'}{' '}
                                <TripTime iso={point.arrival} />
                            </Dialog.Description>
                        </div>
                        <div>
                            <div className="mb-1.5 flex justify-between text-xs text-slate-600">
                                <span>
                                    {point.miles_from_start} mi from start
                                </span>
                                <span>
                                    {Math.max(
                                        0,
                                        route.distance_miles -
                                            point.miles_from_start,
                                    ).toLocaleString('en-US', {
                                        maximumFractionDigits: 1,
                                    })}{' '}
                                    mi left
                                </span>
                            </div>
                            <div className="h-1.5 overflow-hidden rounded-full bg-mist">
                                <div
                                    className="h-full rounded-full bg-ocean"
                                    style={{
                                        width:
                                            Math.min(
                                                100,
                                                (100 * point.miles_from_start) /
                                                    (route.distance_miles || 1),
                                            ) + '%',
                                    }}
                                />
                            </div>
                        </div>
                        <dl className="grid grid-cols-2 gap-2">
                            {readings.map(({ Icon, name, value, unit }) => (
                                <div
                                    key={name}
                                    className="rounded-lg bg-mist p-3"
                                >
                                    <dt className="flex items-center gap-1.5 text-xs font-medium text-slate-600">
                                        <Icon
                                            className="shrink-0 text-ocean"
                                            size={16}
                                        />
                                        {name}
                                    </dt>
                                    <dd className="mt-1 text-lg font-bold">
                                        {value.toLocaleString('en-US', {
                                            maximumFractionDigits: 4,
                                        })}{' '}
                                        <span className="text-xs font-normal text-slate-600">
                                            {unit}
                                        </span>
                                    </dd>
                                </div>
                            ))}
                        </dl>
                        <div
                            className="border-l-4 pl-3"
                            style={{ borderColor: RISK_COLORS[point.level] }}
                        >
                            <h3 className="font-bold">Why this rating?</h3>
                            <p className="mt-1 text-sm">
                                {point.level === 'low'
                                    ? 'Wind, rain and snow are below the first risk thresholds.'
                                    : point.reasons.join(' · ')}
                            </p>
                            <p className="mt-1 text-xs text-slate-600">
                                Cargo {load.toLocaleString('en-US')} lb · Gusts
                                are shown for reference.
                            </p>
                        </div>
                    </div>
                    <div className="flex justify-between border-t border-slate-300 px-4 py-3">
                        <button
                            className="checkpoint-nav"
                            disabled={index === 0}
                            onClick={() => onChange(index - 1)}
                        >
                            <ArrowLeft size={16} />
                            Previous
                        </button>
                        <button
                            className="checkpoint-nav"
                            disabled={index === total - 1}
                            onClick={() => onChange(index + 1)}
                        >
                            Next
                            <ArrowRight size={16} />
                        </button>
                    </div>
                </Dialog.Popup>
            </Dialog.Portal>
        </Dialog.Root>
    );
}
