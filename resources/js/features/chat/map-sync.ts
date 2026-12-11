import { useChatStore } from '@/stores/chat';
import { useMapStore } from '@/stores/map';
import { chatEngine } from './engine';
import type { ChatEvent } from './types';

let unsubscribe: (() => void) | null = null;

/**
 * Turns a click, a drawing and a turned arrow on the map into events of
 * the conversation, also while the panel is closed. Starts once and keeps
 * running; the machine decides what to take (M10).
 */
export function ensureMapSync(
    engine: { dispatch(event: ChatEvent): void } = chatEngine,
): void {
    if (unsubscribe !== null) {
        return;
    }

    unsubscribe = useMapStore.subscribe((state, prev) => {
        if (state.selection !== prev.selection && state.selection !== null) {
            engine.dispatch({
                type: 'map_selected',
                selection: state.selection,
                panelOpen: useChatStore.getState().open,
            });
        }

        if (state.aspectDeg !== prev.aspectDeg && state.selection !== null) {
            engine.dispatch({
                type: 'aspect_changed',
                selection: state.selection,
                deg: state.aspectDeg,
            });
        }
    });
}

export function stopMapSyncForTests(): void {
    unsubscribe?.();
    unsubscribe = null;
}
