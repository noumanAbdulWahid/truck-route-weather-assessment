import type { RiskLevelDTO, TripPlanResponseRouteDTO } from '@/types/dto/trips';

export const RISK_LEVELS: RiskLevelDTO[] = [
    'low',
    'moderate',
    'high',
    'severe',
    'no_travel',
];

export const RISK_LABELS: Record<RiskLevelDTO, string> = {
    low: 'Low',
    moderate: 'Moderate',
    high: 'High',
    severe: 'Severe',
    no_travel: 'No Travel',
};

export const RISK_COLORS: Record<RiskLevelDTO, string> = {
    low: '#16a34a',
    moderate: '#eab308',
    high: '#f97316',
    severe: '#dc2626',
    no_travel: '#7e22ce',
};

export function riskRank(level: RiskLevelDTO): number {
    return RISK_LEVELS.indexOf(level);
}

export function riskSummary(route: TripPlanResponseRouteDTO): string {
    const miles = route.miles_by_level;
    const distance = (value: number) =>
        value.toLocaleString('en-US', { maximumFractionDigits: 1 }) + ' mi';
    return [
        miles.no_travel > 0 ? 'No Travel ' + distance(miles.no_travel) : null,
        'Severe ' + distance(miles.severe),
        'High ' + distance(miles.high),
        'Avg risk ' + route.average_risk.toFixed(2),
    ]
        .filter(Boolean)
        .join(' · ');
}
