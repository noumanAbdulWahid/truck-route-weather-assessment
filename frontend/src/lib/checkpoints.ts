import type { Feature, FeatureCollection, Point } from 'geojson';
import type { TripPlanResponseRouteDTO } from '@/types/dto/trips';
import { RISK_COLORS } from './risk';
type CheckpointProperties = {
    routeIndex: number;
    index: number;
    color: string;
};
export function checkpointPoints(
    routes: TripPlanResponseRouteDTO[],
): FeatureCollection<Point, CheckpointProperties> {
    const features: Feature<Point, CheckpointProperties>[] = [];
    for (const [routeIndex, route] of routes.entries()) {
        for (let index = 0; index < route.checkpoints.length; index++) {
            const checkpoint = route.checkpoints[index];
            features.push({
                type: 'Feature',
                properties: {
                    routeIndex,
                    index,
                    color: RISK_COLORS[checkpoint.level],
                },
                geometry: {
                    type: 'Point',
                    coordinates: [checkpoint.longitude, checkpoint.latitude],
                },
            });
        }
    }
    return { type: 'FeatureCollection', features };
}
