import { useContext } from 'react';
import { formatDateTime } from '@/lib/format';
import { TripZone } from '@/lib/tripZone';
export function TripTime({ iso }: { iso: string }) {
    const zone = useContext(TripZone);
    return <time dateTime={iso}>{formatDateTime(iso, zone)}</time>;
}
