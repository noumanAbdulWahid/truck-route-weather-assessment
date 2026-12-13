import { Combobox } from '@base-ui/react/combobox';
import { LoaderCircle, MapPin } from 'lucide-react';
import { useEffect, useState } from 'react';

import { useDebounce } from '@/hooks/useDebounce';
import { ApiError, searchPlaces } from '@/lib/api';
import type { PlaceSearchResponsePlaceDTO } from '@/types/dto/trips';

const MIN_QUERY_LENGTH = 2;
const TYPING_PAUSE_MILLISECONDS = 300;

const FREIGHT_HUBS: PlaceSearchResponsePlaceDTO[] = [
    { name: 'Chicago, IL', latitude: 41.8832, longitude: -87.6324 },
    { name: 'Dallas, TX', latitude: 32.778, longitude: -96.7962 },
    { name: 'Atlanta, GA', latitude: 33.749, longitude: -84.388 },
    { name: 'Los Angeles, CA', latitude: 34.0522, longitude: -118.2437 },
    { name: 'Memphis, TN', latitude: 35.1495, longitude: -90.049 },
    { name: 'Indianapolis, IN', latitude: 39.7684, longitude: -86.1581 },
    { name: 'Kansas City, MO', latitude: 39.0997, longitude: -94.5786 },
    { name: 'Denver, CO', latitude: 39.7392, longitude: -104.9903 },
];

type PlaceSearchProps = {
    label: string;
    value: PlaceSearchResponsePlaceDTO | null;
    onChange: (place: PlaceSearchResponsePlaceDTO | null) => void;
    error?: string | undefined;
};

export function PlaceSearch({
    label,
    value,
    onChange,
    error,
}: PlaceSearchProps) {
    const [text, setText] = useState('');
    const [places, setPlaces] = useState<PlaceSearchResponsePlaceDTO[]>([]);
    const [isLoading, setIsLoading] = useState(false);
    const [searchError, setSearchError] = useState<string | null>(null);
    const query = useDebounce(text.trim(), TYPING_PAUSE_MILLISECONDS);

    useEffect(() => {
        // A picked place's name needs no search.
        if (
            query !== text.trim() ||
            query.length < MIN_QUERY_LENGTH ||
            query === value?.name
        ) {
            return;
        }
        const controller = new AbortController();

        async function search() {
            setIsLoading(true);
            try {
                const results = await searchPlaces(query, controller.signal);
                if (controller.signal.aborted) return;
                setPlaces(results);
                setSearchError(null);
            } catch (caught) {
                if (controller.signal.aborted) {
                    return;
                }
                if (caught instanceof ApiError) {
                    setSearchError(caught.message);
                } else {
                    throw caught;
                }
            } finally {
                if (!controller.signal.aborted) {
                    setIsLoading(false);
                }
            }
        }

        void search();
        return () => controller.abort();
    }, [query, value?.name, text]);

    let options = places;
    if (text.trim().length < MIN_QUERY_LENGTH) {
        options = FREIGHT_HUBS;
    } else if (value && !places.includes(value)) {
        options = [value, ...places];
    }

    return (
        <div>
            <Combobox.Root
                items={options}
                value={value}
                filter={null}
                inputValue={text}
                itemToStringLabel={(item) => item.name}
                onValueChange={(place) => {
                    setIsLoading(false);
                    onChange(place);
                    setText(place?.name ?? '');
                }}
                onInputValueChange={(v, event) => {
                    setText(v);
                    if (event.reason === 'input-change') {
                        onChange(null);
                        setPlaces([]);
                        setSearchError(null);
                        setIsLoading(v.trim().length >= MIN_QUERY_LENGTH);
                    }
                }}
            >
                <Combobox.Label className="caption">{label}</Combobox.Label>
                <div className="relative">
                    <MapPin
                        aria-hidden
                        className="absolute top-3 left-3 text-ocean"
                        size={18}
                    />
                    <Combobox.Input
                        aria-label={label}
                        aria-busy={isLoading}
                        className="field px-10"
                        placeholder="City or address"
                    />
                    {isLoading && (
                        <LoaderCircle
                            aria-hidden="true"
                            size={18}
                            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 animate-spin text-ocean motion-reduce:animate-none"
                        />
                    )}
                </div>
                <Combobox.Portal>
                    <Combobox.Positioner
                        sideOffset={4}
                        className="z-50 w-(--anchor-width)"
                    >
                        <Combobox.Popup
                            className={
                                isLoading || searchError
                                    ? 'hidden'
                                    : 'flyout max-h-60 overflow-auto'
                            }
                        >
                            <Combobox.Empty className="px-3 empty:hidden">
                                {!isLoading &&
                                    !searchError &&
                                    'No places found'}
                            </Combobox.Empty>
                            <Combobox.List>
                                {(
                                    item: PlaceSearchResponsePlaceDTO,
                                    index: number,
                                ) => (
                                    <Combobox.Item
                                        className="menu-row"
                                        key={index}
                                        value={item}
                                    >
                                        <MapPin
                                            aria-hidden
                                            size={15}
                                            className="shrink-0 text-ocean"
                                        />
                                        {item.name}
                                    </Combobox.Item>
                                )}
                            </Combobox.List>
                        </Combobox.Popup>
                    </Combobox.Positioner>
                </Combobox.Portal>
            </Combobox.Root>
            {(error || searchError) && (
                <p role="alert" className="text-red-700">
                    {error ?? searchError}
                </p>
            )}
        </div>
    );
}
