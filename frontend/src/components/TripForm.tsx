import { Route } from 'lucide-react';
import { useState, type FormEvent } from 'react';

import { PlaceSearch } from '@/components/PlaceSearch';
import { type ApiError, firstFieldError } from '@/lib/api';
import {
    originZone,
    wallTime,
    departureOptions,
    horizon,
    hourMs,
} from '@/lib/dates';
import type {
    PlaceSearchResponsePlaceDTO,
    TripPlanRequestDTO,
} from '@/types/dto/trips';

// Must match the backend serializers.
import { DeparturePicker, IntervalPicker } from './TripControls';
const MAX_LOAD_LBS = 45_000;

const PICK_FROM_LIST = 'Pick a place from the list.';

type TripFormProps = {
    isLoading: boolean;
    error: ApiError | null;
    onSubmit: (
        trip: TripPlanRequestDTO,
        destinationName: string,
        originName: string,
    ) => void;
};

export function TripForm({ isLoading, error, onSubmit }: TripFormProps) {
    const [origin, setOrigin] = useState<PlaceSearchResponsePlaceDTO | null>(
        null,
    );
    const [destination, setDestination] =
        useState<PlaceSearchResponsePlaceDTO | null>(null);
    const [now, setNow] = useState(Date.now);
    const zone = origin ? originZone(origin) : 'America/New_York';
    const [customWall, setCustomWall] = useState<string | null>(null);
    const nextHour = (Math.floor(now / hourMs) + 1) * hourMs;
    const wall = customWall ?? wallTime(nextHour, zone);
    const [occurrence, setOccurrence] = useState<number | null>(null);
    const options = departureOptions(wall, zone);
    const choice =
        options.length === 2
            ? (occurrence ??
              (customWall === null ? options.indexOf(nextHour) : 0))
            : 0;
    const instant = options[choice];
    function changeOrigin(place: PlaceSearchResponsePlaceDTO | null) {
        setOrigin(place);
        setNow(Date.now());
        setOccurrence(null);
    }
    function departureError(current: number) {
        if (!origin) return;
        if (instant === undefined)
            return 'Choose a valid local time. The clock may skip this hour.';
        if (instant < current) return 'Pick a later departure time.';
        if (instant > current + horizon)
            return 'Choose a departure no more than 13 days from now.';
    }
    const [loadLbs, setLoadLbs] = useState('30000');
    const [everyMiles, setEveryMiles] = useState(25);
    const [triedToSubmit, setTriedToSubmit] = useState(false);
    function handleSubmit(event: FormEvent<HTMLFormElement>) {
        event.preventDefault();
        setTriedToSubmit(true);
        const current = Date.now();
        setNow(current);
        if (
            !origin ||
            !destination ||
            checkLoad(loadLbs) ||
            departureError(current)
        ) {
            return;
        }
        onSubmit(
            {
                origin: {
                    latitude: origin.latitude,
                    longitude: origin.longitude,
                },
                destination: {
                    latitude: destination.latitude,
                    longitude: destination.longitude,
                },
                departure: new Date(instant).toISOString(),
                load_lbs: Number(loadLbs),
                every_miles: everyMiles,
            },
            destination.name,
            origin.name,
        );
    }

    const serverErrors = error?.fieldErrors;
    const errors = {
        origin: triedToSubmit && !origin ? PICK_FROM_LIST : undefined,
        destination: triedToSubmit && !destination ? PICK_FROM_LIST : undefined,
        departure:
            departureError(now) ?? firstFieldError(serverErrors, 'departure'),
        load: checkLoad(loadLbs) ?? firstFieldError(serverErrors, 'load_lbs'),
    };

    return (
        <form className="grid min-w-0 gap-4" onSubmit={handleSubmit}>
            <PlaceSearch
                label="From"
                value={origin}
                onChange={changeOrigin}
                error={errors.origin}
            />
            <PlaceSearch
                label="To"
                value={destination}
                onChange={setDestination}
                error={errors.destination}
            />
            <DeparturePicker
                zone={zone}
                now={now}
                wall={wall}
                options={options}
                choice={choice}
                onChoice={setOccurrence}
                onChange={(v) => {
                    setCustomWall(v);
                    setOccurrence(null);
                }}
            />
            <div className="grid grid-cols-2 gap-3">
                <label>
                    <span className="caption">Cargo (lb)</span>
                    <input
                        className="field"
                        type="number"
                        required
                        min={1}
                        max={MAX_LOAD_LBS}
                        value={loadLbs}
                        onChange={(e) => setLoadLbs(e.target.value)}
                    />
                </label>
                <IntervalPicker
                    value={everyMiles}
                    onChange={setEveryMiles}
                />{' '}
            </div>
            {(errors.departure || errors.load || error) && (
                <p role="alert" className="notice">
                    {errors.departure ?? errors.load ?? error?.message}
                </p>
            )}
            <button className="action" disabled={isLoading}>
                <Route size={18} />
                {isLoading ? 'Checking routes…' : 'Find truck routes'}
            </button>
        </form>
    );
}

function checkLoad(loadLbs: string): string | undefined {
    const pounds = Number(loadLbs);
    if (loadLbs === '' || pounds < 1 || pounds > MAX_LOAD_LBS) {
        return `Enter a load from 1 to ${MAX_LOAD_LBS.toLocaleString('en-US')} lb.`;
    }
    return undefined;
}
