import { expect, it } from 'vite-plus/test';
import { prefillForm } from '../../lib/prefill';
import { emptyProgress } from '../../lib/steps';
import { filledForm, packFixture } from '../../test/fixtures';
import { bodyText, expectInOrder, measure } from '../../test/pdf';
import { toDocumentData } from '../document-data';
import { layoutAnnex1 } from './annex-1';

function layout(form = filledForm()) {
    return layoutAnnex1(
        toDocumentData(packFixture(), form, emptyProgress(), '2026-12-04'),
        measure,
    );
}

it('follows the original contractor statement', () => {
    const text = bodyText(layout());

    expectInOrder(text, [
        'Prilog 1:',
        '(naziv privrednog društva, pravnog lica odnosno preduzetnika)',
        'I Z J A V L J U J E M',
        'DA JE OBJEKAT - ELEKTRANA',
        'Naziv: Fotonaponska elektrana 3,9 kW',
        'Lokacija (mjesto): Podgorica',
        'Katastarska opština i parcela: Podgorica III, 2090/144',
        'Tip objekta: porodična stambena kuća',
        'Namjena objekta: proizvodnja električne energije za sopstvenu potrošnju (kupac-proizvođač)',
        'Korišćena primarna energija: sunce',
        'I. izgrađen u skladu sa:',
        'izdatim od strane CEDIS-a broj:',
        'DA NEMA SKRIVENIH MANA I DA JE PODOBAN ZA UPOTREBU',
        'Pod krivičnom i materijalnom odgovornošću',
        '(mjesto i datum)',
        '(potpis ovlašćenog lica)',
    ]);
    expect(text).not.toContain('0101990210005');
    expect(text).not.toContain('Đurović');
});

it('names the contractor', () => {
    const form = filledForm();
    form.technical.contractorName = 'Sunce Gradnja d.o.o.';

    expect(bodyText(layout(form))).toContain(
        'Prilog 1: Sunce Gradnja d.o.o. (naziv privrednog društva',
    );
});

it('prints no missing values for an empty form', () => {
    const text = bodyText(
        layout(prefillForm(packFixture(), '2026-12-04', null)),
    );

    for (const bad of ['null', 'undefined', 'NaN']) {
        expect(text).not.toContain(bad);
    }
});
