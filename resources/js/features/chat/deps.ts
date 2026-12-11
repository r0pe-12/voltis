import { router } from '@inertiajs/react';
import { submitAssessment } from '@/features/assess';
import type { BillBlock } from '@/features/assess';
import { fetchBuildingAt } from '@/features/map/building-picker';
import { searchPlaces } from '@/features/map/geocode';
import type { PlaceCandidate } from '@/features/map/geocode';
import { apiGet } from '@/lib/api';
import { parameters } from '@/routes/api';
import type {
    AssessRequest,
    AssessResponse,
    BuildingAtResponse,
    ParametersResponse,
} from '@/types/contracts';
import { billBlockFor } from './tariffs';

/** What the chat engine needs from the outside world. */
export type ChatDeps = {
    searchPlaces(query: string): Promise<PlaceCandidate[]>;
    fetchBuildingAt(lat: number, lng: number): Promise<BuildingAtResponse>;
    loadBillBlock(connectionKw: number): Promise<BillBlock | null>;
    submitAssessment(request: AssessRequest): Promise<AssessResponse>;
    visit(url: string): void;
    isPhone(): boolean;
};

export const realDeps: ChatDeps = {
    searchPlaces,
    fetchBuildingAt: (lat, lng) => fetchBuildingAt(lat, lng),
    loadBillBlock: async (connectionKw) => {
        try {
            const response = await apiGet<ParametersResponse>(parameters.url());

            return billBlockFor(response, connectionKw);
        } catch {
            return { kind: 'tariffs' };
        }
    },
    submitAssessment,
    visit: (url) => router.visit(url),
    isPhone: () => window.matchMedia('(max-width: 767px)').matches,
};
