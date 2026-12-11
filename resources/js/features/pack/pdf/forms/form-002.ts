import type { Address } from '../../lib/form';
import type { PackDocumentData } from '../document-data';
import { fullName } from '../document-data';
import { FlowWriter } from '../flow';
import type { Measure, PdfDoc } from '../types';
import { FONT_SIZE } from '../types';
import { valueOrBlank } from './blank';

const SECTION_GAP = 8;
const LEFT_WIDTH = 330;
const RIGHT_WIDTH = 153;

/** The seven attachments of 153-DEV-002 (also listed on the steps sheet). */
export const FORM_002_ATTACHMENTS = [
    'izvod iz registra sa PIB-om i žiro računom za pravna lica;',
    'punomoćje za zastupanje (kada zahtjev podnosi punomoćnik);',
    'izjavu ovlašćenog izvođača radova da je elektrana izvedena skladu sa tehničkim propisima, zakonima, i da su izvedeni radovi usklađeni sa tehničkim uslovima za priključenje koje je izdao CEDIS;',
    'izvještaj (stručni nalaz) ovlašćene organizacije da predmetne instalacije korisnika sistema ispunjavaju tehničke uslove kojim se obezbjeđuje sigurnost ljudi i imovine;',
    'licenca firme izvođača radova i odgovornog izvođača radova;',
    'prijavu građenja komunalnom inspektoru lokalne jedinice samouprave;',
    'ateste proizvođača opreme;',
] as const;

function addressRows(w: FlowWriter, address: Address): void {
    w.inline([
        { label: '- Mjesto:', value: address.place, width: LEFT_WIDTH },
        {
            label: 'Poštanski broj:',
            value: address.postalCode,
            width: RIGHT_WIDTH,
        },
    ]).inline([
        { label: '- Ulica:', value: address.street, width: LEFT_WIDTH },
        { label: 'Broj:', value: address.houseNo, width: RIGHT_WIDTH },
    ]);
}

function emptyAddressRows(w: FlowWriter): void {
    addressRows(w, { street: '', houseNo: '', postalCode: '', place: '' });
}

/** Obavještenje 153-DEV-002 in the layout of the original (p. 12–13). */
export function layoutForm002(d: PackDocumentData, measure: Measure): PdfDoc {
    const { technical, personal, connection } = d.form;
    const w = new FlowWriter({
        title: 'Obavještenje 153-DEV-002',
        measure,
        header: {
            kind: 'form',
            left: 'CEDIS',
            heading: 'OBAVJEŠTENJE O ISPUNJENOSTI TEHNIČKIH USLOVA',
            code: '153-DEV-002',
        },
    });
    const section = (text: string): void => {
        w.gap(SECTION_GAP).text(text, { weight: 'bold' });
    };

    w.inline([{ label: 'Broj:', value: '', width: 240 }])
        .inline([{ label: 'Od:', value: '', width: 240, unit: 'godine' }])
        .gap(SECTION_GAP)
        .text(
            'Na osnovu člana 62 Zakona o korišćenju energije iz obnovljivih izvora ("Službeni list Crne Gore", br. 082/24 od 23.08.2024. godine):',
        )
        .gap(4)
        .text('dostavljam', { align: 'center' })
        .gap(6)
        .text(
            `Obavještenje o ispunjenosti tehničkih uslova broj ${valueOrBlank(technical.conditionsNo, 10)} od ${valueOrBlank(technical.conditionsDate, 10)} i o izgradnji elektrane, u svrhu zaključenja Ugovora o priključenju kupca–proizvođača na distributivni sistem i obavještenja potrebnog da bi se sa izabranim snabdjevačem mogao zaključiti Ugovor o kupoprodaji električne energije`,
            { weight: 'bold', align: 'center' },
        );

    section('I. PODACI O LICU KOJE DOSTAVLJA OBAVJEŠTENJE:');
    w.gap(4)
        .text('( popuniti za fizičko lice )', { weight: 'bold' })
        .inline([
            {
                label: 'Ime , Ime oca i prezime',
                value: fullName(personal, 'first_last'),
                width: LEFT_WIDTH,
            },
            { label: 'JMB:', value: personal.jmb, width: RIGHT_WIDTH },
        ])
        .text('Adresa:');
    addressRows(w, personal.residence);
    w.inline([
        {
            label: 'Podaci za kontakt: E-mail:',
            value: personal.email,
            width: 290,
        },
        { label: 'Telefon:', value: personal.phone, width: 193 },
    ]);

    w.gap(6)
        .text('( popuniti za pravno lice )', { weight: 'bold' })
        .field('Puni naziv i sjedište pravnog lica odnosno preduzetnika', '')
        .inline([{ label: 'PIB:', value: '', width: 240 }])
        .inline([
            { label: 'Registracioni broj', value: '', width: 200 },
            {
                label: 'Broj žiro računa i naziv poslovne banke',
                value: '',
                width: 283,
            },
        ])
        .field('Ime i prezime odgovornog lica:', '')
        .text('Adresa za prijem službene pošte:');
    emptyAddressRows(w);
    w.inline([
        { label: 'Osoba za kontakt:', value: '', width: 180 },
        { label: 'E-mail:', value: '', width: 160 },
        { label: 'Telefon:', value: '', width: 143 },
    ]).inline([{ label: 'M.P.:', value: '', width: 200 }]);

    w.gap(6)
        .text(
            'zastupan po PUNOMOĆNIKU (ukoliko lice koje dostavlja obavještenje ima punomoćnika)',
            { weight: 'bold' },
        )
        .inline([
            { label: 'Ime i prezime:', value: '', width: LEFT_WIDTH },
            { label: 'JMB:', value: '', width: RIGHT_WIDTH },
        ])
        .text('Adresa:');
    emptyAddressRows(w);
    w.inline([
        { label: 'Podaci za kontakt:E-mail:', value: '', width: 290 },
        { label: 'Telefon:', value: '', width: 193 },
    ]);

    section('II. PODACI O OBJEKTU');
    w.inline([
        {
            label: '- Lokacija objekta (mjesto):',
            value: d.location,
            width: 230,
        },
        { label: 'parcela br.', value: technical.parcelNo, width: 120 },
        {
            label: 'K.O.',
            value: technical.cadastralMunicipality,
            width: 133,
        },
    ])
        .field(
            '- Korišćena primarna energija (voda, vjetar, sunce, biomasa, otpad, itd. )',
            'sunce',
        )
        .field('- Instalisana snaga elektrane', technical.sngKva, {
            unit: 'kVA',
        })
        .field('- Naponski nivo priključka', '0,4', { unit: 'kV' })
        .text('Adresa:');
    addressRows(w, personal.objectAddress);

    section('III. BROJ OBRAČUNSKIH MJERNIH MJESTA ( BROJ MJERNIH UREĐAJA )');
    const billingPointNo = connection.billingPointNo.trim();
    w.gap(4)
        .choices(
            [
                {
                    label:
                        billingPointNo === ''
                            ? 'Obračunsko'
                            : `Obračunsko ${billingPointNo}`,
                    checked: billingPointNo !== '',
                    blank: billingPointNo === '',
                },
                { label: 'Broj', checked: false, blank: true },
            ],
            { inline: true },
        )
        .text('(upisati broj obračunskog mjernog mjesta)', {
            size: FONT_SIZE.note,
        })
        .gap(14)
        .sideBySide(
            110,
            (left) => {
                left.inline([
                    { label: 'Mjesto:', value: connection.place, width: 260 },
                ]).inline([
                    { label: 'Datum:', value: connection.date, width: 260 },
                ]);
            },
            (right) => {
                const column = { indent: 300, align: 'center' as const };
                right
                    .text('Podnosilac zahtjeva', column)
                    .gap(18)
                    .field('', '', { indent: 320 })
                    .text('/potpis**', column)
                    .gap(14)
                    .text('M.P.', column)
                    .text('( za pravna lica )', column);
            },
        )
        .gap(6)
        .text(
            '** Svojim potpisom potvrđujem tačnost i potpunost podataka navedenih u ovom Zahtjevu',
            { size: FONT_SIZE.note, underline: true },
        );

    section('OBAVEZNI PRILOZI:');

    return w
        .choices(
            FORM_002_ATTACHMENTS.map((label) => ({ label, checked: false })),
        )
        .finish();
}
