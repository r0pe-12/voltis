import { expect, it } from 'vite-plus/test';
import { packFixture } from '../test/fixtures';
import { prefillForm } from './prefill';
import { validatePersonal } from './validate';

function form() {
    return prefillForm(packFixture(), '2026-12-04', null);
}

it('allows an empty form', () => {
    expect(validatePersonal(form())).toEqual({});
});

it('reports wrong JMB, postal code and e-mail', () => {
    const jmb = form();
    jmb.personal.jmb = '0101990210006';
    expect(validatePersonal(jmb)).toEqual({
        jmb: 'JMB nije ispravan: provjeri cifre.',
    });

    const postal = form();
    postal.personal.residence.postalCode = '8100';
    expect(validatePersonal(postal)).toEqual({
        residencePostalCode: 'Poštanski broj ima 5 cifara.',
    });

    const email = form();
    email.personal.email = 'ime@';
    expect(validatePersonal(email)).toEqual({
        email: 'E-mail adresa nije ispravna.',
    });
});
