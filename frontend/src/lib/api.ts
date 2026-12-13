import { createRequestCache } from './requestCache';
import {
    isPlaceSearchResponse,
    isTripPlanResponse,
    isHeatmapResponse,
    isObject,
} from './responseGuards';
import type {
    HeatmapRequestDTO,
    HeatmapResponseDTO,
    PlaceSearchResponsePlaceDTO,
    TripPlanRequestDTO,
    TripPlanResponseDTO,
} from '@/types/dto/trips';

export type FieldErrors = Record<string, unknown>;

export class ApiError extends Error {
    status: number;
    fieldErrors: FieldErrors;
    retryAfterSeconds: number | null;

    constructor(
        status: number,
        message: string,
        fieldErrors: FieldErrors,
        retryAfterSeconds: number | null,
    ) {
        super(message);
        this.status = status;
        this.fieldErrors = fieldErrors;
        this.retryAfterSeconds = retryAfterSeconds;
    }
}

const minute = 60_000;
const places = createRequestCache<PlaceSearchResponsePlaceDTO[]>(
    100,
    30 * minute,
);
const plans = createRequestCache<TripPlanResponseDTO>(4, 2 * minute);
const overlays = createRequestCache<HeatmapResponseDTO>(4, 2 * minute);

export function searchPlaces(query: string, signal: AbortSignal) {
    const normalized = query.trim().replace(/\s+/g, ' ');
    return places(normalized.toLowerCase(), signal, async (shared) => {
        const params = new URLSearchParams({ query: normalized });
        const body = await request(
            `places/?${params}`,
            { signal: shared },
            isPlaceSearchResponse,
        );
        return body.places;
    });
}

export function planTrip(trip: TripPlanRequestDTO, signal: AbortSignal) {
    return plans(JSON.stringify(trip), signal, (shared) =>
        request('trip-plans/', postJson(trip, shared), isTripPlanResponse),
    );
}

export function fetchHeatmap(corridor: HeatmapRequestDTO, signal: AbortSignal) {
    return overlays(JSON.stringify(corridor), signal, (shared) =>
        request('heatmap/', postJson(corridor, shared), isHeatmapResponse),
    );
}

export function firstFieldError(
    errors: FieldErrors | undefined,
    field: string,
): string | undefined {
    const messages = errors?.[field];
    if (Array.isArray(messages) && typeof messages[0] === 'string') {
        return messages[0];
    }
    return undefined;
}

function postJson(body: unknown, signal: AbortSignal): RequestInit {
    return {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
        signal,
    };
}

async function request<T>(
    path: string,
    options: RequestInit,
    isExpected: (value: unknown) => value is T,
): Promise<T> {
    let response: Response;
    try {
        response = await fetch(`/api/v1/${path}`, options);
    } catch (error) {
        if (options.signal?.aborted) {
            throw error;
        }
        throw new ApiError(
            0,
            'Could not reach the server. Try again.',
            {},
            null,
        );
    }

    let body: unknown = null;
    try {
        body = await response.json();
    } catch {
        // An error page from a proxy is HTML, not JSON.
    }

    if (!response.ok) {
        throw readError(response, body);
    }
    if (!isExpected(body)) {
        throw new ApiError(
            response.status,
            'The server sent an answer this page cannot read. Try again.',
            {},
            null,
        );
    }
    return body;
}

function readError(response: Response, body: unknown): ApiError {
    const retryAfterSeconds = readRetryAfter(response);
    if (!isObject(body)) {
        return new ApiError(
            response.status,
            'Something went wrong. Try again.',
            {},
            retryAfterSeconds,
        );
    }
    if (typeof body.detail === 'string') {
        return new ApiError(
            response.status,
            body.detail,
            {},
            retryAfterSeconds,
        );
    }

    const message =
        firstFieldError(body, 'non_field_errors') ??
        'Please fix the highlighted fields.';
    return new ApiError(response.status, message, body, retryAfterSeconds);
}

function readRetryAfter(response: Response): number | null {
    const seconds = Number(response.headers.get('Retry-After'));
    if (Number.isInteger(seconds) && seconds > 0) {
        return seconds;
    }
    return null;
}
