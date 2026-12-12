import type { PackStepKey } from '@/types/contracts';

/**
 * Every text of the documentation page (plan cedis-pack, „Tekstovi").
 * `{x}` values come in already formatted.
 */

/**
 * ISO date of the last manual comparison of the three forms with the original
 * CEDIS Procedura 153-DEV v1. Changes only after a new manual comparison.
 */
export const FORMS_CHECKED_ON: string | null = '2026-12-11';

export const MONTHS = [
    'januar',
    'februar',
    'mart',
    'april',
    'maj',
    'jun',
    'jul',
    'avgust',
    'septembar',
    'oktobar',
    'novembar',
    'decembar',
] as const;

const PROCEDURE = 'Procedura 153-DEV v1 (25.09.2025.)';

export const copy = {
    header: {
        eyebrow: (maxKw: string | null): string =>
            maxKw === null
                ? 'Paket za CEDIS'
                : `Paket za CEDIS · do ${maxKw} kW`,
        title: 'Dokumentacija za priključenje',
        subtitle: `Pojednostavljeni postupak za kupca-proizvođača · ${PROCEDURE}`,
        headTitle: 'Dokumentacija za priključenje',
    },
    stepper: ['Uslovi', 'Tehnički podaci', 'Lični podaci', 'Preuzimanje'],
    privacy: {
        title: 'Ovi podaci ne idu na server',
        body: 'JMB, ime, ime oca, adresa stanovanja i telefon ostaju u tvom pregledaču. PDF se pravi na ovom uređaju. Ako sačuvaš nacrt, čuva se sve osim JMB-a.',
    },
    conditions: {
        title: 'Da li paket važi za tvoj krov?',
        inMontenegro: 'Objekat je u Crnoj Gori',
        simplified: (kw: string, maxKw: string | null): string =>
            maxKw === null
                ? `Snaga ${kw} kW je u granici pojednostavljenog postupka`
                : `Snaga ${kw} kW je do ${maxKw} kW: pojednostavljeni postupak`,
        withinConnection: (connectionKw: string): string =>
            `Snaga ne prelazi priključnu snagu (${connectionKw} kW)`,
        notApartment: 'Objekat nije zgrada sa više stanova',
        monophase:
            'Priključak je monofazni: za priključak koji nije trofazni granica važi kao „ekvivalentna snaga". Provjeri sa CEDIS-om prije predaje (Zakon o OIE čl. 62 st. 4).',
        contents:
            'Paket čine Zahtjev 153-DEV-001, Obavještenje 153-DEV-002, Prilog 1 (izjava izvođača), nacrt dopisa za prijavu građenja i lista koraka. Sve se pravi u ovom pregledaču.',
    },
    blocked: {
        title: 'Za ovaj krov Voltis ne pravi paket',
        noPower: 'Za ovu procjenu nema preporučene snage, pa nema ni paketa.',
        outside: 'Objekat nije u Crnoj Gori, pa CEDIS postupak ne važi.',
        apartment:
            'Za zgradu sa više stanova potrebno je zajedničko djelovanje kupaca-proizvođača (ugovor članova, zastupnik), pa se paket ne pravi automatski (Pravilnik od 3.6.2026, čl. 9, 20–22).',
        overConnection: (kw: string, connectionKw: string): string =>
            `Snaga ${kw} kW prelazi priključnu snagu ${connectionKw} kW (Zakon o OIE čl. 62 st. 1). Smanji snagu u procjeni.`,
        overSimplified: (kw: string, maxKw: string | null): string =>
            `Snaga ${kw} kW je iznad granice pojednostavljenog postupka${maxKw === null ? '' : ` od ${maxKw} kW`}: važi redovni postupak, za koji Voltis ne pravi paket.`,
        generic: 'Uslovi za pojednostavljeni postupak nijesu ispunjeni.',
        back: 'Nazad na procjenu',
    },
    notFound: {
        title: 'Procjena nije pronađena',
        body: 'Link je možda pogrešan. Napravi novu procjenu pa pripremi dokumentaciju.',
        action: 'Nova procjena',
    },
    failed: {
        title: 'Podaci paketa nijesu stigli',
        body: 'Provjeri vezu sa internetom i pokušaj ponovo.',
        action: 'Pokušaj ponovo',
    },
    technical: {
        title: 'Tehnički podaci',
        intro: 'Polja obrasca koja Voltis ne zna. Ako ih nemaš, ostavi prazno: u PDF-u ostaje linija za ručni unos.',
        objectType: 'Tip objekta',
        parcelNo: 'Parcela br.',
        cadastralMunicipality: 'Katastarska opština (K.O.)',
        pinnedPlace: {
            title: 'Opština, K.O. i parcela',
            intro: 'Ako ovdje nema automatske vrijednosti (eMapa nije odgovorila), unesi ručno i sačuvaj: Voltis ih onda uvijek koristi za ovu procjenu.',
            municipality: 'Opština',
            cadastralMunicipality: 'Katastarska opština (K.O.)',
            parcelNo: 'Broj parcele',
            save: 'Sačuvaj lokaciju',
            saving: 'Čuvam…',
            saved: 'Sačuvano.',
            failed: 'Nije uspjelo. Pokušaj ponovo.',
            clearHint:
                'Ostavi sva tri polja prazna i sačuvaj da bi se obrisao ručni unos.',
        },
        generator: {
            title: 'Generator (invertor)',
            intro: 'Popunjava izvođač, iz deklaracije invertora.',
            generatorCount: 'Broj generatora',
            sngKva: 'Prividna snaga Sng (kVA)',
            pngKw: 'Aktivna snaga Png (kW)',
            ungKv: 'Nazivni napon Ung (kV)',
            ingA: 'Nazivna struja Ing (A)',
            cosPhi: 'Faktor snage cos φ',
            frequencyHz: 'Nazivna frekvencija (Hz)',
            certificate: 'Sertifikat usklađenosti MEST EN 50549-1',
        },
        converterControl: {
            label: 'Upravljanje pretvaračem',
            grid: 'vođeno preko mreže',
            own: 'sopstveno vođenje',
            unknown: 'ne znam još',
        },
        contractor: {
            title: 'Izvođač i tehnički uslovi',
            intro: 'Za Prilog 1 i obavještenje 002. Popuni kad ih imaš.',
            contractorName: 'Naziv izvođača (privredno društvo)',
            conditionsNo: 'Broj tehničkih uslova CEDIS-a',
            conditionsDate: 'Datum tehničkih uslova',
            plantName: 'Naziv elektrane',
            plantPurpose: 'Namjena objekta',
        },
    },
    personal: {
        title: 'Podnosilac zahtjeva (fizičko lice)',
        intro: 'Kao u ličnoj karti. Polja prate obrazac 153-DEV-001.',
        lastName: 'Prezime',
        fatherName: 'Ime oca',
        firstName: 'Ime',
        jmb: 'JMB',
        jmbHint: '13 cifara. Ne čuva se ni u nacrtu.',
        residence: 'Adresa stanovanja',
        objectAddress: 'Adresa objekta',
        objectAddressHint:
            'Lokacija i parcela preuzete iz eMape. Dopuni ulicu i broj.',
        objectAddressHintManual: 'Dopuni adresu objekta.',
        street: 'Ulica',
        houseNo: 'Broj',
        postalCode: 'Poštanski broj',
        place: 'Mjesto',
        phone: 'Kontakt telefon',
        email: 'E-mail',
        emailHint: 'Za obavještenje 002.',
        errors: {
            jmb: 'JMB nije ispravan: provjeri cifre.',
            postalCode: 'Poštanski broj ima 5 cifara.',
            email: 'E-mail adresa nije ispravna.',
        },
    },
    connection: {
        title: 'Priključak i datumi',
        meterNo: 'Broj brojila',
        meterNoHint: 'Sa računa za struju.',
        billingPointNo: 'Broj obračunskog mjernog mjesta',
        billingPointNoHint: 'Sa računa za struju; ide u obavještenje 002.',
        plannedConnection: 'Planirano priključenje',
        plannedConnectionHint: 'Prijedlog: za dva mjeseca.',
        placeAndDate: 'Mjesto i datum',
        place: 'Mjesto',
        date: 'Datum',
        saveDraft: 'Sačuvaj nacrt na ovom uređaju (bez JMB-a)',
    },
    buttons: {
        back: 'Nazad',
        next: 'Dalje',
        makePdfs: 'Napravi PDF-ove',
        makingPdfs: 'Pravim PDF-ove…',
    },
    prefilled: {
        title: 'Voltis je već popunio',
        installedKw: 'Instalisana snaga',
        primaryEnergy: 'Primarna energija',
        primaryEnergyValue: 'sunce',
        generatorType: 'Vrsta generatora',
        generatorTypeValue: 'fotonaponski, sa invertorom',
        generatorTypeValueShort: 'fotonaponski',
        operation: 'Način rada',
        operationValue: 'paralelno sa mrežom',
        voltage: 'Naponski nivo priključka',
        voltageValue: '0,4 kV',
        kwhYear: 'Godišnja proizvodnja',
        kwhMonth: 'Proizvodnja po mjesecima',
        kwhMonthShort: 'Po mjesecima',
        kwhMonthValue: '12 vrijednosti',
        parcel: 'Parcela',
        parcelValue: (
            parcelNo: string,
            cadastralMunicipality: string,
        ): string =>
            cadastralMunicipality === ''
                ? parcelNo
                : `${parcelNo}, K.O. ${cadastralMunicipality}`,
    },
    steps: {
        title: 'Koraci i rokovi',
        intro: 'Predaja je lično, na arhivi CEDIS-a. Voltis ne predaje papire umjesto tebe.',
        items: {
            submit_request: {
                title: 'Predaja zahtjeva 001 na arhivi CEDIS-a',
                note: (): string => 'Dopuna u roku od 3 dana ako nešto fali.',
            },
            technical_conditions: {
                title: 'CEDIS izdaje tehničke uslove ili odbija',
                note: ({ decisionDays }: StepNoteValues): string =>
                    decisionDays === null
                        ? ''
                        : `Najkasnije ${decisionDays} dana.`,
            },
            building_notice: {
                title: 'Prijava građenja opštini (komunalna inspekcija)',
                note: (): string => 'Postupak najviše 30 dana (čl. 74a).',
            },
            installation: {
                title: 'Ugradnja (izvođač)',
                note: ({ installedKw }: StepNoteValues): string =>
                    installedKw === ''
                        ? ''
                        : `Specifikacija iz procjene: ${installedKw} kWp.`,
            },
            completion_notice: {
                title: 'Obavještenje 002 + prilozi CEDIS-u',
                note: (): string =>
                    'Atest o ispravnosti instalacija (čl. 61 st. 2).',
            },
            cedis_inspection: {
                title: 'CEDIS pregled, brojilo, Ugovor o priključenju',
                note: (): string => 'Potpis.',
            },
            supply_contract: {
                title: 'Ugovor o kupoprodaji sa snabdjevačem',
                note: (): string =>
                    'Neto mjerenje; godišnje poravnanje 1. aprila.',
            },
        } satisfies Record<
            PackStepKey,
            { title: string; note: (values: StepNoteValues) => string }
        >,
        next: 'sljedeći korak',
        deadline: (date: string): string => `rok: ${date}`,
        submitted: (date: string): string => `predato: ${date}`,
        submittedNoDate: 'predato',
        done: (date: string): string => `urađeno: ${date}`,
        doneNoDate: 'urađeno',
        markDone: 'Označi kao urađeno',
        undo: 'Poništi',
        date: 'Datum',
        guest: 'Napredak se pamti samo na ovom uređaju. Prijavi se da ga Voltis čuva uz tvoj nalog.',
        guestLogin: 'Prijava',
        account: 'Napredak se čuva uz tvoj nalog, bez ličnih podataka.',
        saveError: 'Napredak nije sačuvan. Pokušaj ponovo.',
    },
    download: {
        title: 'Paket je spreman',
        intro: 'Odštampaj, potpiši i predaj lično. Prilozi koje traži CEDIS nijesu dio paketa.',
        documents: [
            'Zahtjev za izdavanje tehničkih uslova (153-DEV-001)',
            'Obavještenje o ispunjenosti tehničkih uslova (153-DEV-002)',
            'Prilog 1: izjava izvođača',
            'Dopis za prijavu građenja (nacrt)',
            'Koraci i rokovi',
        ],
        making: 'Pravim…',
        ready: 'Gotovo',
        zip: 'Preuzmi paket (ZIP)',
        pdf: 'PDF',
        bring001Title: 'Uz zahtjev 001 ponesi:',
        bring001: [
            'Ovjerenu jednopolnu šemu priključenja (projektant ili izvođač)',
            'Originalan list nepokretnosti, ne stariji od 1 mjeseca',
        ],
        failed: 'PDF-ovi nijesu napravljeni. Pokušaj ponovo.',
        retry: 'Pokušaj ponovo',
        edit: 'Izmijeni podatke',
    },
} as const;

export type StepNoteValues = {
    decisionDays: number | null;
    installedKw: string;
};

/**
 * Footer under the form and on every PDF page; „provjereno" appears only
 * after the manual comparison with the original.
 */
export function footerText(checkedOn: string | null): string {
    if (checkedOn === null) {
        return `Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); nije pravni savjet.`;
    }

    const [year, month, day] = checkedOn.split('-').map(Number);

    return `Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); provjereno ${day}.${month}.${year}.; nije pravni savjet.`;
}
