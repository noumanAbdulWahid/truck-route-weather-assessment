import { Select } from '@base-ui/react/select';
import { Dialog } from '@base-ui/react/dialog';
import { useState } from 'react';
import { calendarMonth } from '@/lib/calendar';
import {
    CalendarDays,
    Check,
    ChevronDown,
    ChevronLeft,
    ChevronRight,
    X,
} from 'lucide-react';
import { horizon, wallTime, zoneLabel } from '@/lib/dates';

const intervals = [10, 25, 50].map((value) => ({
    value,
    label: value + ' miles',
}));
export function IntervalPicker({
    value,
    onChange,
}: {
    value: number;
    onChange: (n: number) => void;
}) {
    return (
        <div>
            <span id="interval-label" className="caption">
                Check every
            </span>
            <Select.Root
                items={intervals}
                value={value}
                onValueChange={(n) => {
                    if (n !== null) onChange(n);
                }}
            >
                <Select.Trigger
                    aria-labelledby="interval-label"
                    className="field flex items-center justify-between gap-1"
                >
                    <Select.Value />
                    <Select.Icon>
                        <ChevronDown className="text-ocean" size={17} />
                    </Select.Icon>
                </Select.Trigger>
                <Select.Portal>
                    <Select.Positioner
                        alignItemWithTrigger={false}
                        sideOffset={6}
                        className="z-50 w-(--anchor-width)"
                    >
                        <Select.Popup className="flyout">
                            {intervals.map(({ value, label }) => (
                                <Select.Item
                                    key={value}
                                    value={value}
                                    className="menu-row data-selected:font-bold data-selected:text-ocean"
                                >
                                    <Select.ItemText>{label}</Select.ItemText>
                                    <Select.ItemIndicator className="ml-auto">
                                        <Check size={16} />
                                    </Select.ItemIndicator>
                                </Select.Item>
                            ))}
                        </Select.Popup>
                    </Select.Positioner>
                </Select.Portal>
            </Select.Root>
        </div>
    );
}

const dateText = (day: string, options: Intl.DateTimeFormatOptions) =>
    new Date(day + 'T12:00Z').toLocaleDateString('en-US', {
        ...options,
        timeZone: 'UTC',
    });
type Props = {
    zone: string;
    wall: string;
    now: number;
    options: number[];
    choice: number;
    onChoice: (i: number) => void;
    onChange: (v: string) => void;
};
export function DeparturePicker({
    zone,
    wall,
    now,
    options,
    choice,
    onChange,
    onChoice,
}: Props) {
    const [day, time] = wall.split('T');
    const today = wallTime(now, zone).slice(0, 10);
    const latest = wallTime(now + horizon, zone).slice(0, 10);
    const [offset, setOffset] = useState(0);
    const { first, cells } = calendarMonth(day, offset);
    return (
        <div>
            <div className="caption">Departure</div>
            <div className="grid grid-cols-[minmax(0,1fr)_minmax(7.5rem,0.86fr)] gap-2">
                <Dialog.Root
                    onOpenChange={(open) => {
                        if (open) setOffset(0);
                    }}
                >
                    <Dialog.Trigger
                        className="field flex items-center gap-2 text-sm"
                        aria-label={'Departure date, ' + day}
                    >
                        <CalendarDays
                            size={17}
                            className="shrink-0 text-ocean"
                        />
                        {dateText(day, {
                            weekday: 'short',
                            month: 'short',
                            day: 'numeric',
                        })}
                    </Dialog.Trigger>
                    <Dialog.Portal>
                        <Dialog.Backdrop className="fixed inset-0 z-50 bg-slate-950/40" />
                        <Dialog.Popup className="flyout fixed top-1/2 left-1/2 z-50 max-h-[calc(100dvh-1rem)] w-[min(23rem,calc(100vw-1.5rem))] -translate-x-1/2 -translate-y-1/2 overflow-y-auto p-3 sm:p-5">
                            <div className="flex items-center justify-between">
                                <Dialog.Title className="font-semibold">
                                    Departure date
                                </Dialog.Title>
                                <Dialog.Close
                                    className="month-control"
                                    aria-label="Close calendar"
                                >
                                    <X size={18} />
                                </Dialog.Close>
                            </div>
                            <Dialog.Description className="text-xs text-slate-600">
                                You can plan a trip up to 13 days ahead.
                            </Dialog.Description>
                            <div className="my-3 flex items-center justify-between">
                                <button
                                    type="button"
                                    className="month-control"
                                    aria-label="Previous month"
                                    onClick={() => setOffset((n) => n - 1)}
                                >
                                    <ChevronLeft size={19} />
                                </button>
                                <strong
                                    aria-live="polite"
                                    className="text-base"
                                >
                                    {dateText(first, {
                                        month: 'long',
                                        year: 'numeric',
                                    })}
                                </strong>
                                <button
                                    type="button"
                                    className="month-control"
                                    aria-label="Next month"
                                    onClick={() => setOffset((n) => n + 1)}
                                >
                                    <ChevronRight size={19} />
                                </button>
                            </div>
                            <div className="grid grid-cols-7 place-items-center gap-y-1">
                                {['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'].map(
                                    (d) => (
                                        <span
                                            key={d}
                                            className="mb-1 text-xs font-semibold text-slate-600"
                                        >
                                            {d}
                                        </span>
                                    ),
                                )}
                                {cells.map((d, i) =>
                                    d ? (
                                        <Dialog.Close
                                            key={d}
                                            disabled={d < today || d > latest}
                                            className="calendar-day"
                                            aria-pressed={d === day}
                                            aria-current={
                                                d === today ? 'date' : undefined
                                            }
                                            aria-label={dateText(d, {
                                                dateStyle: 'full',
                                            })}
                                            onClick={() =>
                                                onChange(d + 'T' + time)
                                            }
                                        >
                                            {Number(d.slice(-2))}
                                        </Dialog.Close>
                                    ) : (
                                        <span key={i} />
                                    ),
                                )}
                            </div>
                            <div className="mt-3 flex items-center justify-between border-t border-slate-300 pt-3">
                                <Dialog.Close
                                    className="px-2 py-1.5 font-semibold text-ocean"
                                    onClick={() => onChange(today + 'T' + time)}
                                >
                                    Today
                                </Dialog.Close>
                                {offset !== 0 && (
                                    <button
                                        type="button"
                                        className="text-ocean"
                                        onClick={() => setOffset(0)}
                                    >
                                        Back to selected date
                                    </button>
                                )}
                            </div>
                        </Dialog.Popup>
                    </Dialog.Portal>
                </Dialog.Root>
                <input
                    className="field px-2 text-sm"
                    type="time"
                    aria-label="Departure time"
                    value={time}
                    onChange={(e) => onChange(day + 'T' + e.target.value)}
                    required
                />
            </div>
            {options.length === 2 && (
                <div className="mt-2 flex items-center gap-2 text-xs">
                    Repeated hour
                    {options.map((t, i) => (
                        <button
                            key={t}
                            className="rounded border px-2 py-1 aria-pressed:bg-ocean aria-pressed:text-white"
                            aria-pressed={choice === i}
                            type="button"
                            onClick={() => onChoice(i)}
                        >
                            {zoneLabel(zone, t)}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}
