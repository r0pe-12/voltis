import type { PackDocumentData } from '../document-data';
import { addressLine, fullName } from '../document-data';
import { FlowWriter } from '../flow';
import type { Measure, PdfDoc } from '../types';
import { FONT_SIZE } from '../types';
import { valueOrBlank } from './blank';

const APPLICANT_WIDTH = 260;

/** Draft letter to the municipality: building notice under Art. 74a. */
export function layoutMunicipalLetter(
    d: PackDocumentData,
    measure: Measure,
): PdfDoc {
    const { technical, personal, connection } = d.form;
    const w = new FlowWriter({
        title: 'Prijava građenja – nacrt dopisa',
        measure,
        header: { kind: 'plain', badge: 'NACRT' },
    });

    for (const value of [
        fullName(personal, 'first_last'),
        addressLine(personal.residence),
        personal.phone.trim(),
    ]) {
        w.inline([{ label: '', value, width: APPLICANT_WIDTH }]);
    }

    return w
        .gap(18)
        .inline([
            {
                label: 'Komunalna inspekcija, Opština',
                value: d.location,
                width: 360,
            },
        ])
        .gap(18)
        .text(
            'Predmet: Prijava građenja fotonaponskog sistema na postojećem objektu',
            { weight: 'bold' },
        )
        .gap(10)
        .text(
            'Na osnovu člana 74a Zakona o izgradnji objekata („Službeni list Crne Gore", br. 114/26), prijavljujem građenje fotonaponskog sistema za proizvodnju električne energije, bez građevinske dozvole.',
        )
        .gap(10)
        .text('Podaci o objektu:', { weight: 'bold' })
        .gap(4)
        .table(
            [
                ['Lokacija (mjesto)', d.location],
                ['Adresa objekta', addressLine(personal.objectAddress)],
                ['Parcela br.', technical.parcelNo],
                ['Katastarska opština', technical.cadastralMunicipality],
                [
                    'Instalisana snaga sistema',
                    d.installedKw === '' ? '' : `${d.installedKw} kW`,
                ],
                ['Korišćena primarna energija', 'sunce'],
                ['Izvođač radova', technical.contractorName],
            ],
            [190, 293],
        )
        .gap(10)
        .text('Uz prijavu prilažem:')
        .text(
            '1. Elaborat statičke stabilnosti objekta (licencirani inženjer)',
            {
                indent: 12,
            },
        )
        .text(
            `2. Dokaz o uslovima priključenja (tehnički uslovi CEDIS-a br. ${valueOrBlank(technical.conditionsNo, 10)} od ${valueOrBlank(technical.conditionsDate, 10)})`,
            { indent: 12 },
        )
        .gap(10)
        .text(
            'Napomena: opštinski obrazac prijave građenja nije pronađen; ovo je nacrt dopisa. Prije predaje provjeri u opštini da li postoji propisani obrazac i dodatni prilozi.',
            { size: FONT_SIZE.note },
        )
        .gap(18)
        .sideBySide(
            70,
            (left) => {
                left.inline([
                    {
                        label: 'U',
                        value: connection.place,
                        width: 150,
                        unit: ',',
                    },
                    { label: '', value: connection.date, width: 110 },
                ]);
            },
            (right) => {
                const column = { indent: 300, align: 'center' as const };
                right
                    .text('Podnosilac', column)
                    .gap(18)
                    .field('', '', { indent: 320 })
                    .text('(potpis)', { ...column, size: FONT_SIZE.note });
            },
        )
        .finish();
}
