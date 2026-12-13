import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { it, expect, vi } from 'vitest';
import { WeatherLayer } from './WeatherLayer';

type Grid = import('geojson').FeatureCollection<
    import('geojson').Polygon,
    Record<string, number>
>;
type PaintLayer = {
    beforeId: string;
    layout: { visibility: string };
    paint: Record<string, unknown[]>;
};
const { source, layer } = vi.hoisted(() => ({
    source: vi.fn<(data: Grid) => void>(),
    layer: vi.fn<(props: PaintLayer) => void>(),
}));
vi.mock('react-map-gl/maplibre', () => ({
    Source: ({ data, children }: { data: Grid; children: ReactNode }) => {
        source(data);
        return children;
    },
    Layer: (props: PaintLayer) => {
        layer(props);
        return null;
    },
}));

const hours = Array.from({ length: 49 }, (_, h) =>
    new Date(Date.UTC(2026, 11, 13, h, 45)).toISOString(),
);
const levels = hours.map((_, h) => h % 5);
const forecast = {
    hours,
    latitude_step: 0.5,
    longitude_step: 1,
    cells: [
        { latitude: 40, longitude: -90, risk_by_hour: levels },
        {
            latitude: 41,
            longitude: -89,
            risk_by_hour: levels.map((v) => 4 - v),
        },
    ],
};

it('keeps each corridor cell aligned with its own 49 hourly risks', () => {
    renderToStaticMarkup(<WeatherLayer heatmap={forecast} hour={0} visible />);
    const { features } = source.mock.lastCall![0];
    expect(features).toHaveLength(2);
    expect(features[0].geometry.coordinates[0]).toEqual([
        [-90.5, 39.75],
        [-89.5, 39.75],
        [-89.5, 40.25],
        [-90.5, 40.25],
        [-90.5, 39.75],
    ]);
    levels.forEach((value, h) => {
        expect(features[0].properties['hour_' + h]).toBe(value);
        expect(features[1].properties['hour_' + h]).toBe(4 - value);
    });
});

it.each([0, 0.99, 1, 24, 47.99, 48])(
    'selects the forecast at hour %s below route lines',
    (hour) => {
        renderToStaticMarkup(
            <WeatherLayer heatmap={forecast} hour={hour} visible />,
        );
        const props = layer.mock.lastCall![0];
        expect(props.beforeId).toBe('route-edges');
        expect(props.layout.visibility).toBe('visible');
        for (const key of ['fill-color', 'fill-opacity'])
            expect(props.paint[key][2]).toEqual([
                'get',
                'hour_' + Math.floor(hour),
            ]);
    },
);

it('hides the overlay when toggled off', () => {
    renderToStaticMarkup(
        <WeatherLayer heatmap={forecast} hour={24} visible={false} />,
    );
    expect(layer.mock.lastCall![0].layout.visibility).toBe('none');
});
