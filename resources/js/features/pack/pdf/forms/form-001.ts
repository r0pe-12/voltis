import type { PackDocumentData } from '../document-data';
import { addressLine, fullName, objectAddressLine } from '../document-data';
import { FlowWriter } from '../flow';
import type { Measure, PdfDoc } from '../types';

const GENERATOR_EMPTY = '---';
const SECTION_GAP = 8;

/** Zahtjev 153-DEV-001 in the layout of the original (Procedura 153-DEV v1, p. 10–11). */
export function layoutForm001(d: PackDocumentData, measure: Measure): PdfDoc {
    const { technical, personal, connection } = d.form;
    const w = new FlowWriter({
        title: 'Zahtjev 153-DEV-001',
        measure,
        header: {
            kind: 'form',
            left: 'CEDIS',
            heading:
                'Zahtjev za izdavanje tehničkih uslova za priključenje elektrane na distributivni sistem električne energije',
            code: '153-DEV-001',
        },
    });
    const generator = (value: string): string =>
        value.trim() === '' ? GENERATOR_EMPTY : value;
    const heading = (text: string): void => {
        w.gap(SECTION_GAP).text(text, { weight: 'bold' });
    };

    w.inline([{ label: 'Broj:', value: '', width: 240 }])
        .inline([{ label: 'Od:', value: '', width: 240, unit: 'godine' }])
        .gap(SECTION_GAP)
        .text(
            'Na osnovu člana 62 Zakona o korišćenju energije iz obnovljivih izvora („Službeni list Crne Gore", broj 082/24 od 23.08.2024. godine), podnosim',
        )
        .gap(4)
        .text('Zahtjev za priključenje elektrane na distributivni sistem', {
            weight: 'bold',
            align: 'center',
        });

    heading('Podaci o elektrani:');
    w.text('Osnovni podaci', { weight: 'bold' })
        .field('Tip objekta:', technical.objectType, { bullet: true })
        .field('Lokacija objekta (mjesto):', d.location, { bullet: true })
        .field(
            'Korišćena primarna energija (voda, vjetar, sunce, biomasa, otpad itd.):',
            'sunce',
            { bullet: true },
        )
        .field('Instalisana snaga elektrane:', d.installedKw, {
            bullet: true,
            unit: 'kW',
        })
        .field(
            'Broj brojila preko koga se vrši razmjena električne energije:',
            connection.meterNo,
            { bullet: true },
        )
        .field('Godišnja proizvodnja elektrane:', d.kwhYear, {
            bullet: true,
            unit: 'kWh',
        })
        .gap(6)
        .table(
            [
                [
                    'Procijenjena godišnja proizvodnja po mjesecima ( kWh )',
                    '1',
                    '2',
                    '3',
                    '4',
                    '5',
                    '6',
                ],
                ['', ...d.kwhMonth.slice(0, 6)],
                ['', '7', '8', '9', '10', '11', '12'],
                ['', ...d.kwhMonth.slice(6, 12)],
            ],
            [135, 58, 58, 58, 58, 58, 58],
            { boldFirstColumn: true, merge: [{ row: 0, rows: 4 }] },
        )
        .gap(6)
        .field(
            'Planirano vrijeme priključenja na mrežu:',
            connection.plannedConnection,
            { bullet: true },
        );

    heading(
        'Podaci o generatorima (za više različitih generatora – poseban prilog)',
    );
    w.text('Vrsta generatora:')
        .choices(
            [
                { label: 'a) sinhroni', checked: false },
                { label: 'b) asinhroni', checked: false },
                { label: 'v) invertor', checked: false },
                { label: 'g) fotogeni sa invertorom', checked: true },
            ],
            { indent: 12, inline: true },
        )
        .text('Tehnički podaci za generator:')
        .gap(4)
        .table(
            [
                ['Podaci o generatoru'],
                ['Broj generatora', technical.generatorCount],
                ['Redni broj', '1', '2', '3', '4'],
                ...(
                    [
                        ['Prividna snaga Sng (kVA)', technical.sngKva],
                        ['Aktivna snaga Png (kW)', technical.pngKw],
                        ['Nazivni napon Ung (kV)', technical.ungKv],
                        ['Nazivna struja Ing (A)', technical.ingA],
                        ['Faktor snage cos φ', technical.cosPhi],
                        ['Nazivna frekvencija (Hz)', technical.frequencyHz],
                    ] as const
                ).map(([label, value]) => [
                    label,
                    generator(value),
                    GENERATOR_EMPTY,
                    GENERATOR_EMPTY,
                    GENERATOR_EMPTY,
                ]),
                [
                    'Sertifikat usklađenosti standarda MEST EN 50549-1',
                    technical.certificate,
                ],
            ],
            [203, 70, 70, 70, 70],
            { boldFirstColumn: true, boldFirstRow: true },
        );

    heading('Samo za elektranu na vjetar');
    w.field('koeficijent flikera generatora cf1 =', '', { indent: 12 })
        .field('koeficijent flikera elektrane cfMEL =', '', { indent: 12 })
        .field('maksimalna snaga u trajanju 60 s: Smax', '', {
            indent: 12,
            unit: 'kVA',
        })
        .text('struje viših harmonika: poseban prilog', { indent: 12 });

    heading('Samo za pretvarače');
    w.text('upravljanje:', { indent: 12 })
        .choices(
            [
                {
                    label: 'a) vođeno preko mreže',
                    checked: technical.converterControl === 'grid',
                },
                {
                    label: 'b) sopstveno vođenje',
                    checked: technical.converterControl === 'own',
                },
            ],
            { indent: 24, inline: true },
        )
        .text('struje viših harmonika: poseban prilog', { indent: 12 });

    heading('Priključenje na elektrodistributivni sistem:');
    w.text('Način rada elektrane:')
        .choices(
            [
                {
                    label: 'paralelan rad sa mrežom Operatora distributivnog sistema',
                    checked: true,
                },
                {
                    label: 'kombinovani rad (paralelan/ostrvski)',
                    checked: false,
                    blank: true,
                },
            ],
            { indent: 12 },
        )
        .field('Naponski nivo priključka na mrežu', '0,4', { unit: 'kV' });

    heading('Priložena dokumentacija:');
    w.text('- Ovjerena jednopolna šema priključenja elektrane,', {
        indent: 12,
    }).text('- Originalan List nepokretnosti.', { indent: 12 });

    w.gap(SECTION_GAP).text('Podaci o podnosiocu zahtjeva za fizička lica:', {
        weight: 'bold',
        align: 'center',
    });
    w.gap(2).table(
        [
            ['Prezime, ime oca i ime', fullName(personal, 'last_first')],
            ['Jedinstveni matični broj', personal.jmb],
            ['Adresa stanovanja', addressLine(personal.residence)],
            ['Adresa objekta koji se priključuje', objectAddressLine(d)],
            ['Kontakt telefon', personal.phone],
        ],
        [190, 293],
        { boldFirstColumn: true },
    );

    w.gap(SECTION_GAP).text('Podaci o podnosiocu zahtjeva za pravna lica:', {
        weight: 'bold',
        align: 'center',
    });
    w.gap(2).table(
        [
            'Puni naziv i sjedište pravnog lica odnosno preduzetnika',
            'Adresa za prijem službene pošte',
            'Adresa za obavljanje privredne djelatnosti',
            'Ime i prezime odgovornog lica',
            'Broj žiro računa i naziv poslovne banke',
            'PIB',
            'Registracioni broj',
            'Kontakt telefon',
        ].map((label) => [label, '']),
        [190, 293],
        { boldFirstColumn: true },
    );

    return w
        .gap(16)
        .inline([
            { label: 'U', value: connection.place, width: 220, unit: ',' },
        ])
        .gap(10)
        .inline([
            {
                label: 'dana',
                value: connection.date,
                width: 220,
                unit: 'godine',
            },
        ])
        .finish();
}
