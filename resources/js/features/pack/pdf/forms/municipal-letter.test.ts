import { expect, it } from 'vite-plus/test';
import { emptyProgress } from '../../lib/steps';
import { filledForm, packFixture } from '../../test/fixtures';
import { bodyText, expectInOrder, measure } from '../../test/pdf';
import { toDocumentData } from '../document-data';
import { layoutMunicipalLetter } from './municipal-letter';

it('drafts the building notice', () => {
    const doc = layoutMunicipalLetter(
        toDocumentData(
            packFixture(),
            filledForm(),
            emptyProgress(),
            '2026-12-04',
        ),
        measure,
    );

    expect(
        doc.ops.some(
            (o) => o.kind === 'text' && o.chrome && o.text === 'NACRT',
        ),
    ).toBe(true);
    expectInOrder(bodyText(doc), [
        'Komunalna inspekcija, Opština Podgorica',
        'Predmet: Prijava građenja fotonaponskog sistema na postojećem objektu',
        'člana 74a Zakona o izgradnji objekata',
        'Instalisana snaga sistema 3,9 kW',
        '1. Elaborat statičke stabilnosti objekta (licencirani inženjer)',
        '2. Dokaz o uslovima priključenja',
        'Napomena: opštinski obrazac prijave građenja nije pronađen',
    ]);
});

it('leaves the municipality blank when unknown', () => {
    const doc = layoutMunicipalLetter(
        toDocumentData(
            packFixture({ location: { value: null, src: 'user' } }),
            filledForm(),
            emptyProgress(),
            '2026-12-04',
        ),
        measure,
    );
    const text = bodyText(doc);

    expect(text).toContain('Komunalna inspekcija, Opština');
    expect(text).not.toContain('Opština Podgorica');
    expect(text).not.toContain('null');
});
