import { memo, useMemo } from 'react';
import type { ExpressionSpecification } from 'maplibre-gl';
import type { Feature, FeatureCollection, Polygon } from 'geojson';
import { Layer, Source } from 'react-map-gl/maplibre';

import { RISK_COLORS } from '@/lib/risk';
import type { HeatmapResponseDTO } from '@/types/dto/trips';

type WeatherLayerProps = {
    heatmap: HeatmapResponseDTO;
    hour: number;
    visible: boolean;
};

export const WeatherLayer = memo(function WeatherLayer({
    heatmap,
    hour,
    visible,
}: WeatherLayerProps) {
    // Built once; the slider only swaps the colour rule.
    const squares = useMemo(() => gridSquares(heatmap), [heatmap]);

    const level: ExpressionSpecification = ['get', 'hour_' + Math.floor(hour)];
    return (
        <Source id="weather" type="geojson" data={squares}>
            <Layer
                id="weather-squares"
                type="fill"
                layout={{ visibility: visible ? 'visible' : 'none' }}
                beforeId="route-edges"
                paint={{
                    // Antialiased edges overlap and draw seams between squares.
                    'fill-antialias': false,
                    'fill-color': [
                        'interpolate',
                        ['linear'],
                        level,
                        0,
                        RISK_COLORS.low,
                        1,
                        RISK_COLORS.moderate,
                        2,
                        RISK_COLORS.high,
                        3,
                        RISK_COLORS.severe,
                        4,
                        RISK_COLORS.no_travel,
                    ],
                    // Low risk stays faint so the covered corridor still shows.
                    'fill-opacity': [
                        'interpolate',
                        ['linear'],
                        level,
                        0,
                        0.1,
                        1,
                        0.31,
                        2,
                        0.41,
                        3,
                        0.52,
                        4,
                        0.64,
                    ],
                }}
            />
        </Source>
    );
});

// MapLibre stringifies arrays, so each hour gets its own property.
function gridSquares(heatmap: HeatmapResponseDTO): FeatureCollection<Polygon> {
    const halfHeight = heatmap.latitude_step / 2;
    const halfWidth = heatmap.longitude_step / 2;

    const features: Feature<Polygon>[] = [];
    for (const cell of heatmap.cells) {
        const properties: Record<string, number> = {};
        for (let hour = 0; hour < cell.risk_by_hour.length; hour++) {
            properties[`hour_${hour}`] = cell.risk_by_hour[hour];
        }

        const south = cell.latitude - halfHeight;
        const north = cell.latitude + halfHeight;
        const west = cell.longitude - halfWidth;
        const east = cell.longitude + halfWidth;
        features.push({
            type: 'Feature',
            properties,
            geometry: {
                type: 'Polygon',
                coordinates: [
                    [
                        [west, south],
                        [east, south],
                        [east, north],
                        [west, north],
                        [west, south],
                    ],
                ],
            },
        });
    }
    return { type: 'FeatureCollection', features };
}
