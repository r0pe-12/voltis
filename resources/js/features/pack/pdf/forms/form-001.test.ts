import { expect, it } from 'vite-plus/test';
import { prefillForm } from '../../lib/prefill';
import { emptyProgress } from '../../lib/steps';
import { filledForm, packFixture } from '../../test/fixtures';
import { bodyText, expectInOrder, marks, measure } from '../../test/pdf';
import { addressLine, toDocumentData } from '../document-data';
import { PAGE } from '../types';
import { layoutForm001 } from './form-001';

const data = toDocumentData(
    packFixture(),
    filledForm(),
    emptyProgress(),
    '2026-12-04',
);

it('follows the field order of the original 153-DEV-001', () => {
    const doc = layoutForm001(data, measure);

    expectInOrder(bodyText(doc), [
        'Broj:',
        'Od:',
        'godine',
        'Na osnovu člana 62 Zakona o korišćenju energije iz obnovljivih izvora',
        'Zahtjev za priključenje elektrane na distributivni sistem',
        'Podaci o elektrani:',
        'Osnovni podaci',
        'Tip objekta: porodična stambena kuća',
        'Lokacija objekta (mjesto): Podgorica',
        'Korišćena primarna energija (voda, vjetar, sunce, biomasa, otpad itd.): sunce',
        'Instalisana snaga elektrane: 3,9 kW',
        'Broj brojila preko koga se vrši razmjena električne energije: 12345678',
        'Godišnja proizvodnja elektrane: 4.994 kWh',
        'Procijenjena godišnja proizvodnja po mjesecima',
        '1 2 3 4 5 6',
        '246 273 409 468 533 569',
        '7 8 9 10 11 12',
        '620 578 460 374 244 219',
        'Planirano vrijeme priključenja na mrežu: februar 2027.',
        'Podaci o generatorima (za više različitih generatora – poseban prilog)',
        'a) sinhroni',
        'g) fotogeni sa invertorom',
        'Podaci o generatoru',
        'Prividna snaga Sng (kVA) --- --- --- ---',
        'Faktor snage cos φ',
        'MEST EN 50549-1',
        'Samo za elektranu na vjetar',
        'Samo za pretvarače',
        'a) vođeno preko mreže',
        'b) sopstveno vođenje',
        'Priključenje na elektrodistributivni sistem:',
        'paralelan rad sa mrežom Operatora distributivnog sistema',
        'Naponski nivo priključka na mrežu 0,4 kV',
        'Priložena dokumentacija:',
        'Ovjerena jednopolna šema priključenja elektrane,',
        'Originalan List nepokretnosti.',
        'Podaci o podnosiocu zahtjeva za fizička lica:',
        'Prezime, ime oca i ime Đurović Šćepan Čedo',
        'Jedinstveni matični broj 0101990210005',
        'Adresa stanovanja Ulica Slobode 12, 81000 Podgorica',
        'Adresa objekta koji se priključuje Aerodromska 22, 81000 Podgorica (parcela 2090/144, K.O. Podgorica III)',
        'Kontakt telefon 067 123 456',
        'Podaci o podnosiocu zahtjeva za pravna lica:',
        'PIB',
        'Registracioni broj',
        'U Podgorica',
        'dana 4.12.2026. godine',
    ]);
    // vrsta generatora (g), upravljanje (prazno), način rada (paralelan)
    expect(marks(doc)).toEqual([
        false,
        false,
        false,
        true,
        false,
        false,
        true,
        false,
    ]);
    expect(
        doc.ops.some(
            (o) =>
                o.kind === 'text' &&
                o.chrome &&
                o.text === 'Oznaka: 153-DEV-001',
        ),
    ).toBe(true);
});

it('leaves unknown values as blank lines', () => {
    const unknownPack = packFixture({
        location: { value: null, src: 'user' },
        parcel_no: { value: null, src: 'user' },
        cadastral_municipality: { value: null, src: 'user' },
    });
    const blank = layoutForm001(
        toDocumentData(
            unknownPack,
            prefillForm(unknownPack, '2026-12-04', null),
            emptyProgress(),
            '2026-12-04',
        ),
        measure,
    );
    const text = bodyText(blank);
    const lines = (doc: typeof blank): number =>
        doc.ops.filter((o) => o.kind === 'line').length;

    for (const bad of ['null', 'undefined', 'NaN', ' 0 ']) {
        expect(text).not.toContain(bad);
    }
    expect(text).toContain('Lokacija objekta (mjesto):');
    expect(text).toContain('Prezime, ime oca i ime');
    expect(lines(blank)).toBeGreaterThan(lines(layoutForm001(data, measure)));
});

it('fills the first generator column and the converter control', () => {
    const form = filledForm();
    form.technical.sngKva = '4,0';
    form.technical.converterControl = 'grid';
    const doc = layoutForm001(
        toDocumentData(packFixture(), form, emptyProgress(), '2026-12-04'),
        measure,
    );

    expect(bodyText(doc)).toContain('Prividna snaga Sng (kVA) 4,0 --- --- ---');
    expect(marks(doc)).toEqual([
        false,
        false,
        false,
        true,
        true,
        false,
        true,
        false,
    ]);
});

it('keeps a very long address inside the page', () => {
    const form = filledForm();
    form.personal.residence.street = 'Bulevar '.repeat(20);
    const doc = layoutForm001(
        toDocumentData(packFixture(), form, emptyProgress(), '2026-12-04'),
        measure,
    );
    const texts = doc.ops.filter((o) => o.kind === 'text');

    texts.forEach((t) => {
        expect(t.x).toBeGreaterThanOrEqual(PAGE.marginX - 0.01);
        expect(t.x + measure(t.text, t.size, t.weight)).toBeLessThanOrEqual(
            PAGE.width - PAGE.marginX + 0.01,
        );
    });
    expect(
        texts.filter((t) => t.text.includes('Bulevar')).length,
    ).toBeGreaterThanOrEqual(2);
    expect(bodyText(doc)).toContain(addressLine(form.personal.residence));
});

it('is deterministic', () => {
    expect(layoutForm001(data, measure)).toEqual(layoutForm001(data, measure));
});
