import { copy } from '../copy';
import type { PackFormState } from './form';
import { isValidJmb } from './jmb';

export type PersonalErrorField =
    | 'jmb'
    | 'residencePostalCode'
    | 'objectPostalCode'
    | 'email';

export type PersonalErrors = Partial<Record<PersonalErrorField, string>>;

const POSTAL_CODE = /^\d{5}$/;
const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Empty fields are allowed (a blank line in the PDF); filled ones must be valid. */
export function validatePersonal(form: PackFormState): PersonalErrors {
    const { personal } = form;
    const errors: PersonalErrors = {};
    const jmb = personal.jmb.trim();
    const residencePostalCode = personal.residence.postalCode.trim();
    const objectPostalCode = personal.objectAddress.postalCode.trim();
    const email = personal.email.trim();

    if (jmb !== '' && !isValidJmb(jmb)) {
        errors.jmb = copy.personal.errors.jmb;
    }

    if (residencePostalCode !== '' && !POSTAL_CODE.test(residencePostalCode)) {
        errors.residencePostalCode = copy.personal.errors.postalCode;
    }

    if (objectPostalCode !== '' && !POSTAL_CODE.test(objectPostalCode)) {
        errors.objectPostalCode = copy.personal.errors.postalCode;
    }

    if (email !== '' && !EMAIL.test(email)) {
        errors.email = copy.personal.errors.email;
    }

    return errors;
}
