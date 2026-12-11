import { vi } from 'vite-plus/test';
import { useAssessmentStore } from '@/stores/assessment';
import { useChatStore } from '@/stores/chat';
import { useMapStore } from '@/stores/map';
import { stopMapSyncForTests } from '../map-sync';

/** Empty stores, no map, no sync: the state of a fresh tab. */
export function resetChatWorld(): void {
    useChatStore.getState().reset();
    useMapStore.setState({
        selection: null,
        aspectDeg: null,
        highlightedId: null,
        mode: 'browse',
    });
    useAssessmentStore.getState().reset();
    sessionStorage.clear();
    stopMapSyncForTests();
    useMapStore.getState().registerFlyTo(null);
}

export function fakeDeps() {
    return {
        searchPlaces: vi.fn(),
        fetchBuildingAt: vi.fn(),
        loadBillBlock: vi.fn().mockResolvedValue({ kind: 'tariffs' }),
        submitAssessment: vi.fn(),
        visit: vi.fn(),
        isPhone: vi.fn(() => false),
    };
}
