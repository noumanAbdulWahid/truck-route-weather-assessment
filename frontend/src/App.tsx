import { createTimeline } from './lib/timeline';
import { CheckpointDialog } from './components/CheckpointDialog';
import { TripZone } from './lib/tripZone';
import { originZone } from './lib/dates';
import { lazy, Suspense, useState } from 'react';
import { Layers, Moon, Sun, Pencil, MapPinned, ArrowRight } from 'lucide-react';
import { ForecastPanel } from '@/components/ForecastPanel';
import { RouteList } from '@/components/RouteList';
import { TripForm } from '@/components/TripForm';
import { useHeatmap } from '@/hooks/useHeatmap';
import { useTripPlan } from '@/hooks/useTripPlan';
import type { TripPlanRequestDTO } from '@/types/dto/trips';
import { formatDateTime } from '@/lib/format';
const RouteMap = lazy(async () => ({
    default: (await import('@/components/RouteMap')).RouteMap,
}));
export function App() {
    const {
        plan,
        destinationName,
        error,
        isLoading,
        planRoutes,
        selectedIndex,
        selectRoute,
    } = useTripPlan();
    const [dark, setDark] = useState(
        () => document.documentElement.dataset.theme === 'dark',
    );
    function toggleTheme() {
        const mode = dark ? 'light' : 'dark';
        document.documentElement.dataset.theme = mode;
        setDark(!dark);
        try {
            localStorage.setItem('route-theme', mode);
        } catch {
            /* Private browsing can disable storage. */
        }
    }
    const [submitted, setSubmitted] = useState<TripPlanRequestDTO | null>(null);
    const [overlay, setOverlay] = useState(true);
    const forecast = useHeatmap();
    const [timeline] = useState(() => createTimeline());
    const [checkpoint, setCheckpoint] = useState<number | null>(null);
    const [preview, setPreview] = useState<number | null>(null);
    const [editing, setEditing] = useState(true);
    const [origin, setOrigin] = useState('');
    async function submit(
        trip: TripPlanRequestDTO,
        destination: string,
        from: string,
    ) {
        forecast.cancel();
        setOverlay(true);
        setPreview(null);
        setCheckpoint(null);
        timeline.seek(0);
        const result = await planRoutes(trip, destination);
        if (result) {
            setOrigin(from);
            setSubmitted(trip);
            setEditing(false);
            await forecast.loadHeatmap(result, trip);
        }
    }
    const routes = plan?.routes ?? [];
    const zone = submitted ? originZone(submitted.origin) : 'America/New_York';
    return (
        <div className="lg:flex lg:h-dvh lg:flex-col">
            <header className="relative z-20 flex h-15 shrink-0 items-center gap-2.5 border-b border-white/10 bg-ink px-4 text-white shadow-sm sm:h-16 sm:gap-3 sm:px-5">
                <img
                    src="/favicon.svg"
                    width="36"
                    height="36"
                    className="size-8 sm:size-9"
                    alt=""
                />
                <strong className="pt-0.5 text-lg leading-none font-bold tracking-tight sm:text-xl">
                    Truck Route <span className="text-[#99f6df]">Weather</span>
                </strong>
                <button
                    className="ml-auto inline-flex size-10 shrink-0 items-center justify-center rounded-full bg-white/10 text-teal-50 ring-1 ring-inset ring-white/15 transition-colors hover:bg-white/20 focus-visible:outline-teal-200"
                    title={
                        dark ? 'Switch to light mode' : 'Switch to dark mode'
                    }
                    onClick={toggleTheme}
                    aria-label={
                        dark ? 'Switch to light mode' : 'Switch to dark mode'
                    }
                >
                    {dark ? <Sun size={18} /> : <Moon size={18} />}
                </button>
            </header>
            <TripZone value={zone}>
                <main className="grid min-h-0 flex-1 lg:grid-cols-[380px_1fr]">
                    <aside className="z-10 bg-white p-5 shadow-lg lg:overflow-y-auto">
                        <div className="flex items-center justify-between gap-3">
                            <h1 className="text-xl font-bold tracking-tight">
                                {editing ? 'Plan a trip' : 'Compare routes'}
                            </h1>
                            {plan && (
                                <button
                                    className="flex items-center gap-1 font-semibold text-ocean"
                                    onClick={() => setEditing(!editing)}
                                >
                                    <Pencil size={15} />
                                    {editing ? 'Back to results' : 'Edit trip'}
                                </button>
                            )}
                        </div>
                        <div hidden={!editing} className="mt-4">
                            <p className="mb-4 text-sm text-slate-600">
                                See what the weather will be like along each
                                route.
                            </p>
                            <fieldset disabled={isLoading}>
                                <TripForm
                                    isLoading={isLoading}
                                    error={error}
                                    onSubmit={(...args) => {
                                        void submit(...args);
                                    }}
                                />
                            </fieldset>
                        </div>
                        {plan && !editing && (
                            <>
                                <div className="mt-3 mb-1 flex items-center gap-2 font-semibold">
                                    {origin}
                                    <ArrowRight size={16} />
                                    {destinationName}
                                </div>
                                {submitted && (
                                    <p className="mb-4 text-xs text-slate-600">
                                        {formatDateTime(
                                            submitted.departure,
                                            zone,
                                        )}{' '}
                                        ·{' '}
                                        {submitted.load_lbs.toLocaleString(
                                            'en-US',
                                        )}{' '}
                                        lb · Every {submitted.every_miles} mi
                                    </p>
                                )}
                                <RouteList
                                    onCheckpoint={setCheckpoint}
                                    routes={routes}
                                    selectedIndex={selectedIndex}
                                    onSelect={selectRoute}
                                    onPreview={setPreview}
                                />
                            </>
                        )}
                    </aside>
                    <section
                        className="relative flex min-w-0 flex-col"
                        aria-label="Route map"
                    >
                        <div className="relative h-[48svh] min-h-80 lg:h-auto lg:flex-1">
                            <Suspense
                                fallback={<p className="p-6">Loading map…</p>}
                            >
                                <RouteMap
                                    onCheckpoint={setCheckpoint}
                                    departure={submitted?.departure}
                                    dark={dark}
                                    overlay={overlay}
                                    routes={routes}
                                    selectedIndex={selectedIndex}
                                    previewIndex={preview}
                                    heatmap={plan ? forecast.heatmap : null}
                                    timeline={timeline}
                                    onSelect={selectRoute}
                                />
                            </Suspense>
                            {plan && forecast.heatmap && (
                                <button
                                    aria-pressed={overlay}
                                    className="absolute bottom-10 left-3 z-10 flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-bold shadow aria-pressed:border-ocean"
                                    onClick={() => setOverlay(!overlay)}
                                >
                                    <Layers size={16} className="text-ocean" />
                                    Heatmap{' '}
                                    <span className="text-ocean">
                                        {overlay ? 'On' : 'Off'}
                                    </span>
                                </button>
                            )}
                            <div
                                role="status"
                                className="pointer-events-none absolute top-3 left-3 flex max-w-[78%] items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs font-semibold shadow"
                            >
                                <MapPinned size={16} className="text-ocean" />
                                {isLoading
                                    ? 'Checking roads and weather…'
                                    : plan
                                      ? 'Route ' +
                                        (selectedIndex + 1) +
                                        ' · ETA ' +
                                        formatDateTime(
                                            routes[selectedIndex].arrival,
                                            zone,
                                        )
                                      : 'Truck routes'}
                            </div>
                        </div>
                        <ForecastPanel
                            key={plan ? 'planned' : 'empty'}
                            departure={submitted?.departure}
                            heatmap={plan ? forecast.heatmap : null}
                            isLoading={!!plan && forecast.isLoading}
                            error={plan ? forecast.error : null}
                            timeline={timeline}
                        />
                    </section>
                </main>
                {checkpoint !== null &&
                    submitted &&
                    routes[selectedIndex]?.checkpoints[checkpoint] && (
                        <CheckpointDialog
                            route={routes[selectedIndex]}
                            routeNumber={selectedIndex + 1}
                            index={checkpoint}
                            load={submitted.load_lbs}
                            onChange={setCheckpoint}
                        />
                    )}
            </TripZone>
        </div>
    );
}
