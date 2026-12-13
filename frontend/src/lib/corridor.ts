import type { HeatmapResponseDTO } from '@/types/dto/trips';
import { RISK_LEVELS } from './risk';
export function corridorPeaks(map: HeatmapResponseDTO) {
    return map.hours.map((_, hour) => {
        const peak = map.cells.reduce(
            (max, cell) => Math.max(max, cell.risk_by_hour[hour]),
            -1,
        );
        return RISK_LEVELS[peak] ?? null;
    });
}
