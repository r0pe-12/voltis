import { useState } from 'react';
import SavePlaceController from '@/actions/App/Http/Controllers/Api/Assessment/SavePlaceController';
import { Button } from '@/components/ui/button';
import { ApiError, apiPost } from '@/lib/api';
import type { PackResponse } from '@/types/contracts';
import { copy } from '../copy';
import { PackCard } from './pack-card';
import { TextField } from './text-field';

type SaveStatus = 'idle' | 'saving' | 'saved' | 'failed';

type PinnedPlaceCardProps = {
    pack: PackResponse;
    assessmentId: string;
    onSaved: () => void;
};

/**
 * Lets the person pin Opština, K.O. i broj parcele by hand when eMapa
 * does not answer. A save (even empty, which clears the pin) reloads the
 * pack so the field sources reflect the new state.
 */
export function PinnedPlaceCard({
    pack,
    assessmentId,
    onSaved,
}: PinnedPlaceCardProps) {
    const { pinnedPlace } = copy.technical;
    const [municipality, setMunicipality] = useState<string>(
        pack.location.value ?? '',
    );
    const [cadastral, setCadastral] = useState<string>(
        pack.cadastral_municipality.value ?? '',
    );
    const [parcelNo, setParcelNo] = useState<string>(
        pack.parcel_no.value ?? '',
    );
    const [status, setStatus] = useState<SaveStatus>('idle');

    const save = async () => {
        setStatus('saving');
        try {
            await apiPost<{ ok: boolean }>(
                SavePlaceController.url({ assessment: assessmentId }),
                {
                    parcel_no: parcelNo,
                    cadastral_municipality: cadastral,
                    municipality,
                },
            );
            setStatus('saved');
            onSaved();
        } catch (error) {
            setStatus(error instanceof ApiError ? 'failed' : 'failed');
        }
    };

    return (
        <PackCard
            id="pack-pinned-place"
            title={pinnedPlace.title}
            intro={pinnedPlace.intro}
        >
            <div className="grid gap-4 sm:grid-cols-3">
                <TextField
                    id="pack-pinned-municipality"
                    label={pinnedPlace.municipality}
                    value={municipality}
                    onChange={setMunicipality}
                    autoComplete="off"
                />
                <TextField
                    id="pack-pinned-cadastral"
                    label={pinnedPlace.cadastralMunicipality}
                    value={cadastral}
                    onChange={setCadastral}
                    autoComplete="off"
                />
                <TextField
                    id="pack-pinned-parcel"
                    label={pinnedPlace.parcelNo}
                    value={parcelNo}
                    onChange={setParcelNo}
                    autoComplete="off"
                />
            </div>
            <div className="flex items-center justify-between gap-4">
                <p className="text-xs text-ink-500">{pinnedPlace.clearHint}</p>
                <div className="flex items-center gap-3">
                    {status === 'saved' && (
                        <span
                            role="status"
                            className="text-sm font-medium text-emerald-600"
                        >
                            {pinnedPlace.saved}
                        </span>
                    )}
                    {status === 'failed' && (
                        <span
                            role="alert"
                            className="text-sm font-medium text-rose-600"
                        >
                            {pinnedPlace.failed}
                        </span>
                    )}
                    <Button
                        type="button"
                        onClick={save}
                        disabled={status === 'saving'}
                        className="min-h-11 px-4 font-semibold"
                    >
                        {status === 'saving'
                            ? pinnedPlace.saving
                            : pinnedPlace.save}
                    </Button>
                </div>
            </div>
        </PackCard>
    );
}
