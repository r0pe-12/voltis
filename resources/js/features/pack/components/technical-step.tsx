import { SourceBadge } from '@/components/source-badge';
import { Label } from '@/components/ui/label';
import { RadioGroup, RadioGroupItem } from '@/components/ui/radio-group';
import type { PackResponse } from '@/types/contracts';
import { copy } from '../copy';
import type { ConverterControl, PackFormState } from '../lib/form';
import { PackCard } from './pack-card';
import { PinnedPlaceCard } from './pinned-place-card';
import { TextField } from './text-field';

type Technical = PackFormState['technical'];
type TextKey = Exclude<keyof Technical, 'converterControl'>;

export type FormUpdate = (
    update: (form: PackFormState) => PackFormState,
) => void;

const CONTROL_OPTIONS: {
    value: ConverterControl;
    radio: string;
    label: string;
}[] = [
    {
        value: 'grid',
        radio: 'grid',
        label: copy.technical.converterControl.grid,
    },
    { value: 'own', radio: 'own', label: copy.technical.converterControl.own },
    {
        value: '',
        radio: 'unknown',
        label: copy.technical.converterControl.unknown,
    },
];

/** Step 2: the fields of the forms Voltis does not know. */
export function TechnicalStep({
    form,
    onChange,
    pack,
    assessmentId,
    onPackChanged,
}: {
    form: PackFormState;
    onChange: FormUpdate;
    pack: PackResponse;
    assessmentId: string;
    onPackChanged: () => Promise<void> | void;
}) {
    const { technical } = copy;
    const field = (key: TextKey, label: string, badgeSrc?: string) => (
        <TextField
            id={`pack-${key}`}
            label={label}
            value={form.technical[key]}
            onChange={(value) =>
                onChange((current) => ({
                    ...current,
                    technical: { ...current.technical, [key]: value },
                }))
            }
            autoComplete="off"
            badge={
                badgeSrc === 'emapa' ? (
                    <SourceBadge src="emapa" sources={pack.sources} />
                ) : undefined
            }
        />
    );

    return (
        <>
            <PinnedPlaceCard
                pack={pack}
                assessmentId={assessmentId}
                onSaved={() => {
                    void onPackChanged();
                }}
            />
            <PackCard
                id="pack-technical"
                title={technical.title}
                intro={technical.intro}
            >
                {field('objectType', technical.objectType)}
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('parcelNo', technical.parcelNo, pack.parcel_no.src)}
                    {field(
                        'cadastralMunicipality',
                        technical.cadastralMunicipality,
                        pack.cadastral_municipality.src,
                    )}
                </div>
            </PackCard>
            <PackCard
                id="pack-generator"
                title={technical.generator.title}
                intro={technical.generator.intro}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    {field(
                        'generatorCount',
                        technical.generator.generatorCount,
                    )}
                    {field('sngKva', technical.generator.sngKva)}
                    {field('pngKw', technical.generator.pngKw)}
                    {field('ungKv', technical.generator.ungKv)}
                    {field('ingA', technical.generator.ingA)}
                    {field('cosPhi', technical.generator.cosPhi)}
                    {field('frequencyHz', technical.generator.frequencyHz)}
                    {field('certificate', technical.generator.certificate)}
                </div>
                <fieldset className="flex flex-col gap-2">
                    <legend className="mb-1 text-sm font-medium text-ink-950">
                        {technical.converterControl.label}
                    </legend>
                    <RadioGroup
                        value={
                            CONTROL_OPTIONS.find(
                                (option) =>
                                    option.value ===
                                    form.technical.converterControl,
                            )?.radio ?? 'unknown'
                        }
                        onValueChange={(radio) => {
                            const value =
                                CONTROL_OPTIONS.find(
                                    (option) => option.radio === radio,
                                )?.value ?? '';
                            onChange((current) => ({
                                ...current,
                                technical: {
                                    ...current.technical,
                                    converterControl: value,
                                },
                            }));
                        }}
                        className="flex flex-wrap gap-x-6 gap-y-1"
                    >
                        {CONTROL_OPTIONS.map((option) => (
                            <div
                                key={option.radio}
                                className="flex min-h-11 items-center gap-2"
                            >
                                <RadioGroupItem
                                    id={`pack-control-${option.radio}`}
                                    value={option.radio}
                                />
                                <Label htmlFor={`pack-control-${option.radio}`}>
                                    {option.label}
                                </Label>
                            </div>
                        ))}
                    </RadioGroup>
                </fieldset>
            </PackCard>
            <PackCard
                id="pack-contractor"
                title={technical.contractor.title}
                intro={technical.contractor.intro}
            >
                {field('contractorName', technical.contractor.contractorName)}
                <div className="grid gap-4 sm:grid-cols-2">
                    {field('conditionsNo', technical.contractor.conditionsNo)}
                    {field(
                        'conditionsDate',
                        technical.contractor.conditionsDate,
                    )}
                </div>
                {field('plantName', technical.contractor.plantName)}
                {field('plantPurpose', technical.contractor.plantPurpose)}
            </PackCard>
        </>
    );
}
