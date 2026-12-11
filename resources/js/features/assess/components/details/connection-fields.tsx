import { useId } from 'react';
import { copy } from '../../copy';
import type { DetailsErrors } from '../../lib/details-form';
import { CONNECTION_POWER_ID, phasesId } from './field-ids';
import {
    describedBy,
    FieldError,
    FieldHelp,
    NumberField,
    SectionHeading,
    Segmented,
} from './form-parts';

type Phases = 1 | 3;

const PHASE_OPTIONS = ([1, 3] as const).map((phases) => ({
    value: String(phases) as '1' | '3',
    label: copy.connection.phases.options[phases],
    id: phasesId(phases),
}));

type ConnectionFieldsProps = {
    connectionText: string;
    phases: Phases | null;
    errors: DetailsErrors;
    onConnection: (text: string) => void;
    onPhases: (phases: Phases) => void;
};

/** „Priključak": the connection power and the number of phases. */
export function ConnectionFields({
    connectionText,
    phases,
    errors,
    onConnection,
    onPhases,
}: ConnectionFieldsProps) {
    const titleId = useId();
    const phasesLabelId = useId();
    const phasesHelpId = useId();
    const phasesErrorId = useId();
    const power = copy.connection.power;
    const phasesError = errors.phases;

    return (
        <section aria-labelledby={titleId} className="flex flex-col gap-5">
            <SectionHeading
                id={titleId}
                title={copy.connection.title}
                help={copy.connection.help}
            />
            <div className="grid gap-5 sm:grid-cols-2 sm:gap-4">
                <NumberField
                    id={CONNECTION_POWER_ID}
                    label={power.label}
                    unit={power.unit}
                    help={power.help}
                    error={errors.connection}
                    value={connectionText}
                    onChange={onConnection}
                />
                <div className="flex flex-col gap-1.5">
                    <span
                        id={phasesLabelId}
                        className="text-sm font-medium text-ink-950"
                    >
                        {copy.connection.phases.label}
                    </span>
                    <Segmented
                        value={phases === null ? null : String(phases)}
                        options={PHASE_OPTIONS}
                        labelledBy={phasesLabelId}
                        describedBy={describedBy(
                            phasesHelpId,
                            phasesError !== undefined && phasesErrorId,
                        )}
                        invalid={phasesError !== undefined}
                        onChange={(value) => onPhases(value === '1' ? 1 : 3)}
                    />
                    <FieldHelp id={phasesHelpId}>
                        {copy.connection.phases.help}
                    </FieldHelp>
                    {phasesError !== undefined && (
                        <FieldError id={phasesErrorId}>
                            {phasesError}
                        </FieldError>
                    )}
                </div>
            </div>
        </section>
    );
}
