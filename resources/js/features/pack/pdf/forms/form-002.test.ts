import { expect, it } from 'vite-plus/test';
import { prefillForm } from '../../lib/prefill';
import { emptyProgress } from '../../lib/steps';
import { filledForm, packFixture } from '../../test/fixtures';
import { bodyText, expectInOrder, marks, measure } from '../../test/pdf';
import { toDocumentData } from '../document-data';
import { layoutForm002 } from './form-002';

function layout(form = filledForm()) {
    return layoutForm002(
        toDocumentData(packFixture(), form, emptyProgress(), '2026-12-04'),
        measure,
    );
}

it('follows the field order of the original 153-DEV-002', () => {
    const doc = layout();

    expectInOrder(bodyText(doc), [
        'dostavljam',
        'Obavještenje o ispunjenosti tehničkih uslova broj',
        'i o izgradnji elektrane',
        'I. PODACI O LICU KOJE DOSTAVLJA OBAVJEŠTENJE:',
        '( popuniti za fizičko lice )',
        'Ime , Ime oca i prezime Čedo Šćepan Đurović',
        'JMB: 0101990210005',
        'Mjesto: Podgorica',
        'Poštanski broj: 81000',
        'Ulica: Ulica Slobode',
        'Broj: 12',
        'E-mail: ime@primjer.me',
        'Telefon: 067 123 456',
        '( popuniti za pravno lice )',
        'zastupan po PUNOMOĆNIKU',
        'II. PODACI O OBJEKTU',
        'Lokacija objekta (mjesto): Podgorica',
        'parcela br. 2090/144',
        'K.O. Podgorica III',
        'sunce',
        'Instalisana snaga elektrane',
        'kVA',
        'Naponski nivo priključka 0,4 kV',
        'Ulica: Aerodromska',
        'Broj: 22',
        'III. BROJ OBRAČUNSKIH MJERNIH MJESTA',
        'Obračunsko 700123',
        '(upisati broj obračunskog mjernog mjesta)',
        'Mjesto: Podgorica',
        'Datum: 4.12.2026.',
        'Podnosilac zahtjeva',
        '/potpis**',
        '** Svojim potpisom potvrđujem tačnost i potpunost podataka navedenih u ovom Zahtjevu',
        'OBAVEZNI PRILOZI:',
        'izvod iz registra sa PIB-om i žiro računom za pravna lica;',
        'ateste proizvođača opreme;',
    ]);
    expect(marks(doc)).toEqual([
        true,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
        false,
    ]);

    const withoutBillingPoint = filledForm();
    withoutBillingPoint.connection.billingPointNo = '';
    expect(marks(layout(withoutBillingPoint))[0]).toBe(false);
});

it('never turns kW into kVA', () => {
    expect(bodyText(layout())).not.toContain('3,9 kVA');

    const form = filledForm();
    form.technical.sngKva = '4,0';
    expect(bodyText(layout(form))).toContain(
        'Instalisana snaga elektrane 4,0 kVA',
    );
});

it('prints the technical conditions number when known', () => {
    const form = filledForm();
    form.technical.conditionsNo = '10-10-123';
    form.technical.conditionsDate = '15.1.2027.';

    expect(bodyText(layout(form))).toContain('broj 10-10-123 od 15.1.2027.');
});

it('prints no missing values for an empty form', () => {
    const text = bodyText(
        layout(prefillForm(packFixture(), '2026-12-04', null)),
    );

    for (const bad of ['null', 'undefined', 'NaN']) {
        expect(text).not.toContain(bad);
    }
});
