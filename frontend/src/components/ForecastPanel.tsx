import type { Timeline } from '@/lib/timeline';
import { timeAtHour, forecastFrame } from '@/lib/dates';
import { TripTime } from './TripTime';
import { useEffect, useState, useMemo, useSyncExternalStore } from 'react';

import { corridorPeaks } from '@/lib/corridor';
import { formatDuration } from '@/lib/format';
import { RISK_COLORS, RISK_LABELS, RISK_LEVELS } from '@/lib/risk';
import { Play, Pause, CloudSun } from 'lucide-react';
import type { HeatmapResponseDTO } from '@/types/dto/trips';

type ForecastPanelProps = {
    departure?: string | undefined;
    heatmap: HeatmapResponseDTO | null;
    isLoading: boolean;
    error: string | null;
    timeline: Timeline;
};
const PLAY_HOURS_PER_SECOND = 2;
export function ForecastPanel({
    departure,
    heatmap,
    isLoading,
    error,
    timeline,
}: ForecastPanelProps) {
    const hour = useSyncExternalStore(
        timeline.subscribe,
        timeline.read,
        timeline.read,
    );
    const [isPlaying, setIsPlaying] = useState(false);
    const peaks = useMemo(
        () => (heatmap ? corridorPeaks(heatmap) : []),
        [heatmap],
    );
    const start = departure ?? heatmap?.hours[0];
    const frame =
        heatmap && start ? forecastFrame(heatmap.hours, start, hour) : 0;
    const peak = peaks[frame];
    const lastHour = heatmap ? heatmap.hours.length - 1 : 0;

    useEffect(() => {
        if (!isPlaying || !heatmap) return;
        let previous = performance.now();
        let id: number;
        function tick(now: number) {
            const dt = Math.max(0, Math.min(now - previous, 100));
            previous = now;
            const next = Math.min(
                lastHour,
                timeline.read() + (dt * PLAY_HOURS_PER_SECOND) / 1000,
            );
            timeline.seek(next);
            if (next >= lastHour) setIsPlaying(false);
            else id = requestAnimationFrame(tick);
        }
        id = requestAnimationFrame(tick);
        return () => cancelAnimationFrame(id);
    }, [isPlaying, heatmap, timeline, lastHour]);

    function handlePlayClick() {
        if (!isPlaying && hour >= lastHour) {
            timeline.seek(0);
        }
        setIsPlaying(!isPlaying);
    }

    return (
        <div className="grid gap-3 border-t border-slate-200 bg-white px-5 py-4">
            {error && (
                <p role="alert" className="notice">
                    {error}
                </p>
            )}
            {heatmap ? (
                <>
                    <div className="flex items-center gap-3">
                        <button className="action" onClick={handlePlayClick}>
                            {isPlaying ? (
                                <Pause size={16} />
                            ) : (
                                <Play size={16} />
                            )}
                            {isPlaying ? 'Pause' : 'Play'}
                        </button>
                        <div>
                            <b>
                                <TripTime
                                    iso={timeAtHour(
                                        [start ?? heatmap.hours[0]],
                                        hour,
                                    ).toISOString()}
                                />
                            </b>
                            <p className="text-xs">
                                Forecast ·{' '}
                                <TripTime iso={heatmap.hours[frame]} />
                            </p>
                        </div>
                        {peak && (
                            <div className="ml-auto text-right text-xs">
                                <span className="block text-slate-600">
                                    Area peak
                                </span>
                                <strong className="inline-flex items-center gap-1">
                                    <span
                                        className="size-2.5 rounded-sm"
                                        style={{
                                            background: RISK_COLORS[peak],
                                        }}
                                    />
                                    {RISK_LABELS[peak]}
                                </strong>
                            </div>
                        )}
                    </div>
                    <div className="grid gap-1 text-xs">
                        <div
                            aria-hidden
                            className="flex gap-px overflow-hidden rounded-sm"
                        >
                            {peaks.map((level, i) => (
                                <span
                                    key={i}
                                    title={
                                        '+' +
                                        i +
                                        'h · ' +
                                        (level ? RISK_LABELS[level] : 'Unknown')
                                    }
                                    className="h-2 flex-1"
                                    style={{
                                        background: level
                                            ? RISK_COLORS[level]
                                            : 'transparent',
                                        opacity: i === frame ? 1 : 0.64,
                                    }}
                                />
                            ))}
                        </div>
                        <input
                            aria-label="Hours after departure"
                            type="range"
                            className="min-w-0 w-full cursor-pointer accent-ocean"
                            aria-valuetext={
                                formatDuration(hour * 3600) + ' after departure'
                            }
                            value={hour}
                            min={0}
                            max={lastHour}
                            step={0.001}
                            onPointerDown={() => setIsPlaying(false)}
                            onKeyDown={(e) => {
                                if (
                                    [
                                        'ArrowLeft',
                                        'ArrowRight',
                                        'ArrowUp',
                                        'ArrowDown',
                                    ].includes(e.key)
                                ) {
                                    e.preventDefault();
                                    setIsPlaying(false);
                                    const dir =
                                        e.key === 'ArrowRight' ||
                                        e.key === 'ArrowUp'
                                            ? 1
                                            : -1;
                                    timeline.seek(
                                        Math.max(
                                            0,
                                            Math.min(lastHour, hour + dir),
                                        ),
                                    );
                                }
                            }}
                            onChange={(e) => {
                                setIsPlaying(false);
                                timeline.seek(Number(e.target.value));
                            }}
                        />
                        <div className="flex justify-between text-slate-600">
                            {[0, 12, 24, 36, 48].map((t) => (
                                <span key={t}>{t}h</span>
                            ))}
                        </div>
                    </div>
                </>
            ) : (
                !error && (
                    <p className="flex items-center gap-2 font-semibold">
                        <CloudSun size={20} />
                        {isLoading
                            ? 'Loading weather…'
                            : '48-hour weather forecast'}
                    </p>
                )
            )}
            {heatmap && (
                <p className="text-xs text-slate-600">
                    The heatmap shows the area at the selected hour. Route
                    colors show risk when you reach each checkpoint.
                </p>
            )}
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs">
                {RISK_LEVELS.map((l) => (
                    <span key={l} className="flex items-center gap-1">
                        <span
                            className="size-2.5 rounded-sm"
                            style={{ background: RISK_COLORS[l] }}
                        />
                        {RISK_LABELS[l]}
                    </span>
                ))}
            </div>
        </div>
    );
}
