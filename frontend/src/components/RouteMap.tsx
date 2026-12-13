import { checkpointPoints } from '@/lib/checkpoints';
import { TruckMarker } from './TruckMarker';
import type { Timeline } from '@/lib/timeline';
import { RiskBar } from './RiskBar';
import { ChevronRight } from 'lucide-react';
import { TripTime } from './TripTime';
import {
    useSyncExternalStore,
    useEffect,
    useMemo,
    useRef,
    useState,
} from 'react';
import type { Feature, FeatureCollection, LineString } from 'geojson';
import Map, {
    Layer,
    Marker,
    NavigationControl,
    Popup,
    Source,
    type MapLayerMouseEvent,
    type MapRef,
} from 'react-map-gl/maplibre';
import { setWorkerUrl, type ExpressionSpecification } from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url';

import { WeatherLayer } from '@/components/WeatherLayer';
import { formatDuration, formatMiles } from '@/lib/format';
import { forecastFrame, hourMs } from '@/lib/dates';
import { boundsOfRoutes, labelledCheckpoints, prepareTrack } from '@/lib/geo';
import { colors } from '@/theme';
import { RISK_COLORS, RISK_LABELS, riskSummary } from '@/lib/risk';
import type {
    HeatmapResponseDTO,
    TripPlanResponseRouteDTO,
} from '@/types/dto/trips';

// Bundlers can't find MapLibre's worker on their own.
setWorkerUrl(workerUrl);

const MAP_STYLE = 'https://tiles.openfreemap.org/styles/positron';
const UNITED_STATES = { longitude: -96, latitude: 39, zoom: 3.5 };
const ETA_LABELS = 5;
// Room for the time labels, which are wider than the route's end points.
const ROUTE_PADDING = 100;

type RouteMapProps = {
    departure?: string | undefined;
    dark: boolean;
    overlay: boolean;
    routes: TripPlanResponseRouteDTO[];
    selectedIndex: number;
    previewIndex: number | null;
    heatmap: HeatmapResponseDTO | null;
    timeline: Timeline;
    onCheckpoint: (index: number) => void;
    onSelect: (index: number) => void;
};

type MapPopup = {
    route: TripPlanResponseRouteDTO;

    at: [number, number];
};

export function RouteMap({
    departure,
    dark,
    overlay,
    routes,
    selectedIndex,
    previewIndex,
    heatmap,
    timeline,
    onCheckpoint,
    onSelect,
}: RouteMapProps) {
    const mapRef = useRef<MapRef>(null);
    const [popup, setPopup] = useState<MapPopup | null>(null);
    const [cursor, setCursor] = useState('');
    const [hover, setHover] = useState<{
        route: TripPlanResponseRouteDTO;
        index: number;
    } | null>(null);
    const readFrame = () =>
        heatmap
            ? forecastFrame(
                  heatmap.hours,
                  departure ?? heatmap.hours[0],
                  timeline.read(),
              )
            : 0;
    const frame = useSyncExternalStore(timeline.subscribe, readFrame);

    const selectedRoute = routes[selectedIndex];
    // Shapes are sent once; selection only changes colour rules.
    const lines = useMemo(() => routeLines(routes), [routes]);
    const riskLines = useMemo(
        () => stretchLines(selectedRoute),
        [selectedRoute],
    );
    const isSelected: ExpressionSpecification = [
        '==',
        ['get', 'index'],
        selectedIndex,
    ];
    const isPreviewed: ExpressionSpecification = [
        '==',
        ['get', 'index'],
        previewIndex ?? -1,
    ];
    const points = useMemo(() => checkpointPoints(routes), [routes]);
    const selectedPoints: ExpressionSpecification = [
        '==',
        ['get', 'routeIndex'],
        selectedIndex,
    ];
    const openPopup = popup?.route === selectedRoute ? popup : null;
    const hovered =
        hover && routes.includes(hover.route)
            ? hover.route.checkpoints[hover.index]
            : null;
    const [projection, setProjection] = useState<{ map: MapRef } | null>(null);
    const updateLabels = () => {
        if (mapRef.current) setProjection({ map: mapRef.current });
    };
    const etaLabels = useMemo(
        () =>
            selectedRoute ? labelledCheckpoints(selectedRoute, ETA_LABELS) : [],
        [selectedRoute],
    );

    // Keep the destination first when labels compete for the same space.
    const visibleLabels = useMemo(() => {
        const map = projection?.map;
        if (!map) return etaLabels.slice(-1);
        const occupied: { x: number; y: number }[] = [];
        return [...etaLabels].reverse().filter((point) => {
            const pos = map.project([point.longitude, point.latitude]);
            if (
                occupied.some(
                    (p) =>
                        Math.abs(p.x - pos.x) < 158 &&
                        Math.abs(p.y - pos.y) < 32,
                )
            )
                return false;
            occupied.push(pos);
            return true;
        });
    }, [etaLabels, projection]);
    const track = useMemo(
        () => (selectedRoute ? prepareTrack(selectedRoute) : null),
        [selectedRoute],
    );
    const labelPixels = useMemo(
        () =>
            visibleLabels.map((c) =>
                projection?.map.project([c.longitude, c.latitude]),
            ),
        [projection, visibleLabels],
    );
    const departureMs = selectedRoute
        ? Date.parse(selectedRoute.checkpoints[0].arrival)
        : 0;
    // Only redraw labels when the truck enters or leaves their screen bounds.
    function hiddenLabels() {
        if (!projection || !track || !heatmap) return 0;
        const position = track(departureMs + timeline.read() * hourMs);
        if (!position) return 0;
        const truck = projection.map.project(position);
        return labelPixels.reduce((mask, label, i) => {
            if (!label) return mask;
            const dy = label.y - truck.y;
            return Math.abs(label.x - truck.x) < 88 && dy >= 0 && dy < 54
                ? mask | (1 << i)
                : mask;
        }, 0);
    }
    const hidden = useSyncExternalStore(timeline.subscribe, hiddenLabels);
    const start = selectedRoute?.path[0];
    const end = selectedRoute?.path[selectedRoute.path.length - 1];

    useEffect(() => {
        if (routes.length) {
            mapRef.current?.fitBounds(boundsOfRoutes(routes), {
                padding: ROUTE_PADDING,
                duration: 600,
            });
        }
    }, [routes]);

    function checkpointAt(event: MapLayerMouseEvent) {
        const features = event.features ?? [];
        const hit =
            features.find((f) => f.layer.id === 'checkpoints') ??
            features.find((f) => f.layer.id === 'other-checkpoints');
        if (!hit) return null;
        const routeIndex = Number(hit.properties.routeIndex);
        const index = Number(hit.properties.index);
        const route = routes[routeIndex];
        return route?.checkpoints[index] ? { route, routeIndex, index } : null;
    }
    function handleMouseMove(event: MapLayerMouseEvent) {
        const hit = checkpointAt(event);
        setHover((previous) =>
            previous?.route === hit?.route && previous?.index === hit?.index
                ? previous
                : hit,
        );
    }
    function handleMouseLeave() {
        setCursor('');
        setHover(null);
    }
    function handleMapClick(event: MapLayerMouseEvent) {
        setHover(null);
        setPopup(null);
        const hit = checkpointAt(event);
        if (hit) {
            onSelect(hit.routeIndex);
            onCheckpoint(hit.index);
            return;
        }
        const line = event.features?.find(
            (f) => f.layer.id === 'route-targets',
        );
        if (!line) return;
        const index = Number(line.properties.index);
        if (!routes[index]) return;
        onSelect(index);
        setPopup({
            route: routes[index],
            at: [event.lngLat.lng, event.lngLat.lat],
        });
    }

    return (
        <Map
            ref={mapRef}
            initialViewState={
                selectedRoute
                    ? {
                          bounds: boundsOfRoutes(routes),
                          fitBoundsOptions: { padding: ROUTE_PADDING },
                      }
                    : UNITED_STATES
            }
            mapStyle={
                dark ? 'https://tiles.openfreemap.org/styles/dark' : MAP_STYLE
            }
            interactiveLayerIds={[
                'checkpoints',
                'other-checkpoints',
                'route-targets',
            ]}
            onResize={updateLabels}
            onMoveEnd={updateLabels}
            onLoad={updateLabels}
            onClick={handleMapClick}
            onMouseEnter={() => setCursor('pointer')}
            onMouseLeave={handleMouseLeave}
            onMouseMove={handleMouseMove}
            cursor={cursor}
        >
            <NavigationControl position="top-right" />
            {heatmap && (
                <WeatherLayer
                    visible={overlay}
                    heatmap={heatmap}
                    hour={frame}
                />
            )}
            <Source id="routes" type="geojson" data={lines}>
                <Layer
                    id="route-edges"
                    type="line"
                    filter={isSelected}
                    layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                    paint={{
                        'line-color': colors.white,
                        'line-width': 10,
                    }}
                />
                <Layer
                    id="route-lines"
                    type="line"
                    filter={['!', isSelected]}
                    layout={{
                        'line-join': 'round',
                        'line-cap': 'round',
                        'line-sort-key': ['case', isPreviewed, 1, 0],
                    }}
                    paint={{
                        'line-color': [
                            'case',
                            isPreviewed,
                            colors.primary,
                            colors.routeMuted,
                        ],
                        'line-width': ['case', isPreviewed, 5, 3],
                    }}
                />
                {/* Thin lines are hard to click; this wide one is invisible. */}
                <Layer
                    id="route-targets"
                    type="line"
                    paint={{ 'line-width': 16, 'line-opacity': 0 }}
                />
            </Source>
            <Source id="selected-route" type="geojson" data={riskLines}>
                <Layer
                    id="selected-route-risk"
                    type="line"
                    layout={{ 'line-join': 'round', 'line-cap': 'round' }}
                    paint={{ 'line-width': 6, 'line-color': ['get', 'color'] }}
                />
            </Source>
            <Source
                attribution={
                    '<a href="https://open-meteo.com/" target="_blank" rel="noreferrer">Open-Meteo</a> · <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noreferrer">CC BY 4.0</a>'
                }
                id="checkpoints"
                type="geojson"
                data={points}
            >
                <Layer
                    id="other-checkpoints"
                    type="circle"
                    filter={['!', selectedPoints]}
                    paint={{
                        'circle-radius': 5,
                        'circle-color': ['get', 'color'],
                        'circle-stroke-width': 1.5,
                        'circle-stroke-color': colors.white,
                        'circle-opacity': 0.85,
                    }}
                />
                <Layer
                    filter={selectedPoints}
                    id="checkpoints"
                    type="circle"
                    paint={{
                        'circle-radius': 6,
                        'circle-color': ['get', 'color'],
                        'circle-stroke-color': colors.white,
                        'circle-stroke-width': 2,
                    }}
                />
            </Source>
            {start && (
                <Marker
                    onClick={() => onCheckpoint(0)}
                    longitude={start[0]}
                    latitude={start[1]}
                >
                    <Pin label="A" title="Start" />
                </Marker>
            )}
            {end && (
                <Marker
                    onClick={() =>
                        onCheckpoint(selectedRoute.checkpoints.length - 1)
                    }
                    longitude={end[0]}
                    latitude={end[1]}
                >
                    <Pin label="B" title="Destination" />
                </Marker>
            )}
            {visibleLabels.map((checkpoint, i) =>
                hidden & (1 << i) ? null : (
                    <Marker
                        key={checkpoint.miles_from_start}
                        longitude={checkpoint.longitude}
                        latitude={checkpoint.latitude}
                        anchor="bottom"
                        offset={[0, -14]}
                        style={{ pointerEvents: 'none' }}
                    >
                        <div className="rounded bg-ink px-2 py-1 text-xs font-semibold whitespace-nowrap text-white shadow">
                            <TripTime iso={checkpoint.arrival} />
                        </div>
                    </Marker>
                ),
            )}
            {selectedRoute && heatmap && track && (
                <TruckMarker
                    track={track}
                    route={selectedRoute}
                    timeline={timeline}
                />
            )}
            {hovered && !openPopup && (
                <Popup
                    longitude={hovered.longitude}
                    latitude={hovered.latitude}
                    closeButton={false}
                    closeOnClick={false}
                    offset={10}
                >
                    <p>
                        Route {hover && routes.indexOf(hover.route) + 1} ·{' '}
                        {RISK_LABELS[hovered.level]} at mile{' '}
                        {Math.round(hovered.miles_from_start)},{' '}
                        <TripTime iso={hovered.arrival} />
                    </p>
                </Popup>
            )}
            {openPopup && (
                <Popup
                    maxWidth="min(296px, calc(100vw - 36px))"
                    offset={10}
                    longitude={openPopup.at[0]}
                    latitude={openPopup.at[1]}
                    onClose={() => setPopup(null)}
                    closeOnClick={false}
                >
                    <RouteDetails
                        onInspect={(index) => {
                            setPopup(null);
                            onCheckpoint(index);
                        }}
                        route={openPopup.route}
                        name={'Route ' + (routes.indexOf(openPopup.route) + 1)}
                    />
                </Popup>
            )}
        </Map>
    );
}

function Pin({ label, title }: { label: string; title: string }) {
    return (
        <div
            title={title}
            className="grid size-7 place-items-center rounded-full border-2 border-white bg-ink font-bold text-white shadow"
        >
            {label}
        </div>
    );
}

function RouteDetails({
    route,
    name,
    onInspect,
}: {
    route: TripPlanResponseRouteDTO;
    name: string;
    onInspect: (index: number) => void;
}) {
    const firstRisk = route.checkpoints.findIndex((c) => c.level !== 'low');
    return (
        <div className="grid gap-2">
            <div className="flex items-center gap-2 pr-5">
                <strong className="text-base">{name}</strong>
                {!route.travel_advised ? (
                    <b className="text-purple-800">No Travel</b>
                ) : (
                    route.recommended && (
                        <span className="text-xs font-bold text-ocean">
                            Recommended
                        </span>
                    )
                )}
            </div>
            <div>
                <strong>
                    {formatDuration(route.duration_seconds)} ·{' '}
                    {formatMiles(route.distance_miles)}
                </strong>
                <p className="text-xs text-slate-600">
                    ETA <TripTime iso={route.arrival} />
                </p>
            </div>
            <RiskBar route={route} />
            <p className="text-xs">{riskSummary(route)}</p>
            <button
                className="flex min-h-10 items-center justify-between rounded-lg bg-mist px-2 text-left text-xs font-bold text-ocean"
                onClick={() => onInspect(firstRisk < 0 ? 0 : firstRisk)}
            >
                {firstRisk < 0
                    ? 'View ' + route.checkpoints.length + ' checkpoints'
                    : 'First risk at mile ' +
                      route.checkpoints[firstRisk].miles_from_start}
                <ChevronRight size={16} />
            </button>
        </div>
    );
}

function stretchLines(
    route: TripPlanResponseRouteDTO | undefined,
): FeatureCollection<LineString> {
    if (!route) {
        return { type: 'FeatureCollection', features: [] };
    }
    const features: Feature<LineString>[] = [];
    for (const stretch of route.stretches) {
        features.push({
            type: 'Feature',
            properties: { color: RISK_COLORS[stretch.level] },
            geometry: {
                type: 'LineString',
                coordinates: route.path.slice(
                    stretch.first_point,
                    stretch.last_point + 1,
                ),
            },
        });
    }
    return { type: 'FeatureCollection', features };
}

function routeLines(
    routes: TripPlanResponseRouteDTO[],
): FeatureCollection<LineString> {
    const features: Feature<LineString>[] = [];
    for (let index = 0; index < routes.length; index++) {
        features.push({
            type: 'Feature',
            properties: { index },
            geometry: {
                type: 'LineString',
                coordinates: routes[index].path,
            },
        });
    }
    return { type: 'FeatureCollection', features };
}
