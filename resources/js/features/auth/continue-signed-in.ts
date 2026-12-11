import RoofController from '@/actions/App/Http/Controllers/Api/Roofs/RoofController';
import { apiPost } from '@/lib/api';
import { index, show } from '@/routes/roofs';
import type { RoofResponse, RoofStoreRequest } from '@/types/contracts';

/** The shape Laravel's `uuid` rule accepts. */
const UUID = /^[\da-f]{8}-[\da-f]{4}-[\da-f]{4}-[\da-f]{4}-[\da-f]{12}$/i;

/**
 * The assessment waiting to be saved as a roof, from the `assessment` query
 * of a page URL (`/prijava?assessment=<uuid>`). A value that is no UUID
 * counts as none, so a mangled link still lets the user sign in instead of
 * failing validation of the magic-link request.
 */
export function pendingAssessmentId(url: string): string | null {
    const value = new URL(url, 'http://voltis.invalid').searchParams.get(
        'assessment',
    );

    return value !== null && UUID.test(value) ? value : null;
}

/**
 * Where a signed-in user goes from the login page: the roof saved from the
 * pending assessment, or Moj krov when there is none or saving fails (the
 * roofs page then shows what the account already has).
 */
export async function continueSignedIn(
    assessmentId: string | null,
): Promise<string> {
    if (assessmentId === null) {
        return index.url();
    }

    try {
        const body: RoofStoreRequest = { assessment_id: assessmentId };
        const roof = await apiPost<RoofResponse>(
            RoofController.store.url(),
            body,
        );

        return show.url(roof.id);
    } catch {
        return index.url();
    }
}
