import { Lock } from 'lucide-react';
import { Checkbox } from '@/components/ui/checkbox';
import { Label } from '@/components/ui/label';
import type { PackResponse } from '@/types/contracts';
import { copy } from '../copy';
import type { PackFormState } from '../lib/form';
import type { PersonalErrors } from '../lib/validate';
import { AddressFields } from './address-fields';
import { PackCard } from './pack-card';
import type { FormUpdate } from './technical-step';
import { TextField } from './text-field';

type PersonalText = Exclude<
    keyof PackFormState['personal'],
    'residence' | 'objectAddress'
>;
type ConnectionText = keyof PackFormState['connection'];

/** Ids of the fields that can be invalid, in the order of the form. */
export const PERSONAL_ERROR_FIELDS: Record<keyof PersonalErrors, string> = {
    jmb: 'pack-jmb',
    residencePostalCode: 'pack-residence-postal',
    objectPostalCode: 'pack-object-postal',
    email: 'pack-email',
};

/** Step 3: the applicant and the connection; nothing here leaves the browser. */
export function PersonalStep({
    form,
    onChange,
    errors,
    pack,
}: {
    form: PackFormState;
    onChange: FormUpdate;
    errors: PersonalErrors;
    pack: PackResponse;
}) {
    const { personal, connection } = copy;
    const setPersonal = (key: PersonalText) => (value: string) =>
        onChange((current) => ({
            ...current,
            personal: { ...current.personal, [key]: value },
        }));
    const setConnection = (key: ConnectionText) => (value: string) =>
        onChange((current) => ({
            ...current,
            connection: { ...current.connection, [key]: value },
        }));

    return (
        <>
            <PackCard
                id="pack-personal"
                title={personal.title}
                intro={personal.intro}
            >
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        id="pack-last-name"
                        label={personal.lastName}
                        value={form.personal.lastName}
                        onChange={setPersonal('lastName')}
                        autoComplete="family-name"
                    />
                    <TextField
                        id="pack-father-name"
                        label={personal.fatherName}
                        value={form.personal.fatherName}
                        onChange={setPersonal('fatherName')}
                        autoComplete="off"
                    />
                </div>
                <TextField
                    id="pack-first-name"
                    label={personal.firstName}
                    value={form.personal.firstName}
                    onChange={setPersonal('firstName')}
                    autoComplete="given-name"
                />
                <TextField
                    id={PERSONAL_ERROR_FIELDS.jmb}
                    label={personal.jmb}
                    value={form.personal.jmb}
                    onChange={setPersonal('jmb')}
                    hint={personal.jmbHint}
                    error={errors.jmb}
                    icon={<Lock className="size-4" />}
                    inputMode="numeric"
                    maxLength={13}
                    autoComplete="off"
                />
                <AddressFields
                    id="pack-residence"
                    legend={personal.residence}
                    value={form.personal.residence}
                    onChange={(residence) =>
                        onChange((current) => ({
                            ...current,
                            personal: { ...current.personal, residence },
                        }))
                    }
                    error={errors.residencePostalCode}
                />
                <AddressFields
                    id="pack-object"
                    legend={personal.objectAddress}
                    value={form.personal.objectAddress}
                    onChange={(objectAddress) =>
                        onChange((current) => ({
                            ...current,
                            personal: { ...current.personal, objectAddress },
                        }))
                    }
                    hint={
                        pack.location.src === 'emapa' ||
                        pack.parcel_no.src === 'emapa'
                            ? personal.objectAddressHint
                            : personal.objectAddressHintManual
                    }
                    error={errors.objectPostalCode}
                />
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        id="pack-phone"
                        label={personal.phone}
                        type="tel"
                        value={form.personal.phone}
                        onChange={setPersonal('phone')}
                        autoComplete="tel"
                    />
                    <TextField
                        id={PERSONAL_ERROR_FIELDS.email}
                        label={personal.email}
                        type="email"
                        value={form.personal.email}
                        onChange={setPersonal('email')}
                        hint={personal.emailHint}
                        error={errors.email}
                        autoComplete="email"
                    />
                </div>
            </PackCard>
            <PackCard id="pack-connection" title={connection.title}>
                <div className="grid gap-4 sm:grid-cols-2">
                    <TextField
                        id="pack-meter"
                        label={connection.meterNo}
                        value={form.connection.meterNo}
                        onChange={setConnection('meterNo')}
                        hint={connection.meterNoHint}
                        autoComplete="off"
                    />
                    <TextField
                        id="pack-billing-point"
                        label={connection.billingPointNo}
                        value={form.connection.billingPointNo}
                        onChange={setConnection('billingPointNo')}
                        hint={connection.billingPointNoHint}
                        autoComplete="off"
                    />
                </div>
                <TextField
                    id="pack-planned"
                    label={connection.plannedConnection}
                    value={form.connection.plannedConnection}
                    onChange={setConnection('plannedConnection')}
                    hint={connection.plannedConnectionHint}
                    autoComplete="off"
                />
                <fieldset className="flex flex-col gap-3">
                    <legend className="mb-1 text-sm font-semibold text-ink-950">
                        {connection.placeAndDate}
                    </legend>
                    <div className="grid gap-4 sm:grid-cols-2">
                        <TextField
                            id="pack-place"
                            label={connection.place}
                            value={form.connection.place}
                            onChange={setConnection('place')}
                            autoComplete="off"
                        />
                        <TextField
                            id="pack-date"
                            label={connection.date}
                            value={form.connection.date}
                            onChange={setConnection('date')}
                            autoComplete="off"
                        />
                    </div>
                </fieldset>
                <div className="flex min-h-11 items-center gap-3">
                    <Checkbox
                        id="pack-save-draft"
                        checked={form.saveDraft}
                        onCheckedChange={(checked) =>
                            onChange((current) => ({
                                ...current,
                                saveDraft: checked === true,
                            }))
                        }
                    />
                    <Label htmlFor="pack-save-draft">
                        {connection.saveDraft}
                    </Label>
                </div>
            </PackCard>
        </>
    );
}
