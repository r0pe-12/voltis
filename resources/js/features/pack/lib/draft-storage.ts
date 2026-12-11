import type { PackFormState } from './form';

function draftKey(assessmentId: string): string {
    return `voltis-pack-draft:${assessmentId}`;
}

/** Saves the form on this device, always without the JMB. */
export function saveDraft(assessmentId: string, form: PackFormState): boolean {
    const draft: PackFormState = {
        ...form,
        personal: { ...form.personal, jmb: '' },
    };

    try {
        localStorage.setItem(draftKey(assessmentId), JSON.stringify(draft));

        return true;
    } catch {
        return false;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** The saved draft, or `null` when there is none or it is unreadable. */
export function loadDraft(assessmentId: string): PackFormState | null {
    try {
        const raw = localStorage.getItem(draftKey(assessmentId));

        if (raw === null) {
            return null;
        }

        const draft: unknown = JSON.parse(raw);

        if (
            !isRecord(draft) ||
            !isRecord(draft.technical) ||
            !isRecord(draft.personal) ||
            !isRecord(draft.personal.residence) ||
            !isRecord(draft.personal.objectAddress) ||
            !isRecord(draft.connection)
        ) {
            return null;
        }

        const form = draft as PackFormState;

        return { ...form, personal: { ...form.personal, jmb: '' } };
    } catch {
        return null;
    }
}

export function clearDraft(assessmentId: string): void {
    try {
        localStorage.removeItem(draftKey(assessmentId));
    } catch {
        // Storage blocked: there is nothing to clear.
    }
}
