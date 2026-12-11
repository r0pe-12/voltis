import { apiGet } from '@/lib/api';
import { geocode } from '@/routes/api';
import type { GeocodeResponse } from '@/types/contracts';

/** A place the search found: where to fly and what to call it. */
export type PlaceCandidate = {
    label: string;
    lat: number;
    lng: number;
    source: 'emapa' | 'nominatim';
};

/** The only place that knows the shape of `GeocodeResponse`. */
export function toCandidates(response: GeocodeResponse): PlaceCandidate[] {
    return response.candidates.map(({ label, lat, lng, source }) => ({
        label,
        lat,
        lng,
        source,
    }));
}

/** Places for an address, through the Voltis API (never Nominatim directly). */
export async function searchPlaces(query: string): Promise<PlaceCandidate[]> {
    const response = await apiGet<GeocodeResponse>(geocode.url(), {
        q: query.trim(),
    });

    return toCandidates(response);
}
