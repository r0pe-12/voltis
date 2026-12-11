/**
 * Every text the assess flow shows the user (Detalji krova and Procjena),
 * in Montenegrin. A text with an inserted value is a function that takes the
 * value already formatted. No text of the flow is written anywhere else.
 */

const units = {
    kwh: 'kWh',
    kw: 'kW',
    kwp: 'kWp',
    eur: '€',
    percent: '%',
    wpPerM2: 'Wp/m²',
    m2: 'm²',
    years: 'god.',
    kgPerYear: 'kg/god.',
} as const;

const flatRoof = 'Ravan';

const gableRoof = 'Dvovodni';

const saveAndFollow = 'Sačuvaj i prati';

const preparePack = 'Pripremi dokumentaciju';

const retry = 'Pokušaj ponovo';

const awaitingParameter = 'čeka parametar';

export const copy = {
    units,
    /** `30` → `30°`. */
    degrees: (value: number | string): string => `${value}°`,
    /** The 12 months, January first; `short` is for the phone. */
    months: [
        { label: 'jan', short: 'j' },
        { label: 'feb', short: 'f' },
        { label: 'mar', short: 'm' },
        { label: 'apr', short: 'a' },
        { label: 'maj', short: 'm' },
        { label: 'jun', short: 'j' },
        { label: 'jul', short: 'j' },
        { label: 'avg', short: 'a' },
        { label: 'sep', short: 's' },
        { label: 'okt', short: 'o' },
        { label: 'nov', short: 'n' },
        { label: 'dec', short: 'd' },
    ],
    stepper: ['Krov', 'Detalji', 'Procjena'],
    details: {
        title: 'Detalji krova',
        subtitle: {
            separator: ' · ',
            cadastralMunicipality: (name: string): string => `K.O. ${name}`,
            area: (area: string): string => `krov ${area} m²`,
            facing: (side: string): string => `gleda na ${side}`,
            flat: 'paneli gledaju na jug',
            drawn: 'Nacrtani krov',
            building: 'Zgrada sa mape',
        },
    },
    roofType: {
        title: 'Tip krova',
        options: {
            flat: {
                label: flatRoof,
                short: flatRoof,
                hint: 'paneli na nosačima',
            },
            mono: {
                label: 'Jednovodni',
                short: 'Jednovod.',
                hint: 'jedna kosa ploha',
            },
            gable: {
                label: gableRoof,
                short: gableRoof,
                hint: 'dvije plohe, sljeme',
            },
        },
        error: 'Izaberi tip krova.',
    },
    tilt: {
        title: 'Nagib krova',
        help: 'Izaberi sličicu najbližu svom krovu. Ne moraš znati tačan ugao.',
        presets: [
            { deg: 10, label: '10°', hint: 'blag' },
            { deg: 20, label: '20°', hint: 'umjeren' },
            { deg: 30, label: '30°', hint: 'najčešći' },
            { deg: 40, label: '40°', hint: 'strm' },
        ],
        slider: 'ili unesi tačan nagib',
        flatTitle: 'Nagib panela na nosačima',
        flatHelp:
            'Ako ne izabereš, Voltis uzima najbolji nagib za tvoje mjesto (PVGIS).',
        flatAuto: 'najbolji (PVGIS)',
        flatReset: 'Vrati na najbolji',
        slopedDefault: 'podrazumijevano (Voltis)',
    },
    consumption: {
        title: 'Potrošnja struje',
        help: 'Sa računa. Dovoljan je jedan od tri načina.',
        kinds: {
            kwh_year: { label: 'Godišnje (kWh)', short: 'Godišnje' },
            bill_monthly_eur: { label: 'Mjesečni račun (€)', short: 'Račun €' },
            kwh_monthly: { label: '12 mjeseci', short: '12 mj.' },
        },
        fields: {
            kwh_year: {
                label: 'Godišnja potrošnja',
                help: 'Zbir 12 računa ili podatak sa godišnjeg obračuna.',
                unit: units.kwh,
            },
            bill_monthly_eur: {
                label: 'Prosječan mjesečni račun',
                help: 'Iznos sa računa, sa PDV-om.',
                unit: units.eur,
            },
            kwh_monthly: {
                label: 'Potrošnja po mjesecima',
                help: 'Prepiši kWh sa 12 posljednjih računa.',
                unit: units.kwh,
            },
        },
        billPending:
            'Iz računa još ne možemo izračunati kWh: tarife čekaju potvrdu. Ako možeš, upiši potrošnju u kWh.',
        billAboveTiers: (maxKw: string) =>
            `Za priključke iznad ${maxKw} kW račun još ne pretvaramo u kWh. Upiši potrošnju u kWh.`,
        errors: {
            kwh_year: 'Upiši godišnju potrošnju u kWh, broj veći od 0.',
            bill_monthly_eur: 'Upiši iznos računa u eurima, broj veći od 0.',
            kwh_monthly:
                'Upiši potrošnju za svih 12 mjeseci; zbir mora biti veći od 0.',
        },
        useKwh: 'Unesi u kWh',
    },
    connection: {
        title: 'Priključak',
        help: 'Podaci sa računa ili iz ugovora o priključenju.',
        power: {
            label: 'Priključna snaga',
            help: 'Najveća snaga koju priključak smije da povuče. Piše na računu.',
            unit: units.kw,
            error: 'Upiši priključnu snagu u kW, broj veći od 0.',
        },
        phases: {
            label: 'Vrsta priključka',
            options: { 1: 'Monofazni', 3: 'Trofazni' },
            help: 'Piše na računu ili na brojilu.',
            error: 'Izaberi vrstu priključka.',
        },
    },
    household: {
        discount: { label: 'Imaš popust na struju?', no: 'Ne', yes: 'Da' },
        buildingType: {
            label: 'Vrsta objekta',
            options: {
                house: 'Porodična kuća',
                apartment_building: 'Stambena zgrada sa više stanova',
                other: 'Drugo',
            },
        },
    },
    advanced: {
        toggle: 'Napredno: tvoje vrijednosti (nije obavezno)',
        fields: {
            kwp: {
                label: 'Snaga sistema koju želiš',
                unit: units.kwp,
                help: 'Prazno = Voltis preporučuje.',
            },
            /** `help` is the text without a price; with one, `priceHelp`. */
            price_per_kwp: {
                label: 'Cijena po kWp iz tvoje ponude',
                unit: units.eur,
                help: 'Prazno = vrijednost iz parametara.',
            },
            usable_factor: {
                label: 'Iskoristivi dio krova',
                unit: units.percent,
                help: 'Dio krova na koji staju paneli.',
            },
            panel_wp_per_m2: {
                label: 'Snaga panela po m²',
                unit: units.wpPerM2,
                help: 'Iz deklaracije panela.',
            },
        },
        priceHelp: (price: string): string =>
            `Prazno = ${price} €/kWp iz parametara.`,
        errors: {
            positive: 'Upiši broj veći od 0.',
            percent: 'Upiši procenat od 1 do 100.',
        },
    },
    summary: {
        area: 'Površina krova',
        maxPower: 'Najveća snaga krova',
        side: 'Strana krova',
        change: 'Promijeni na mapi',
        pending: 'računa se u procjeni',
        flatSide: 'jug · paneli na nosačima',
        userSide: (side: string, degrees: string): string =>
            `${side} · ${degrees}°`,
        outlineFacing: (side: string): string => `Krov gleda na ${side}`,
        outline: 'Obris krova',
    },
    cta: {
        submit: 'Izračunaj procjenu',
        note: 'Bez prijave. Rezultat stiže za nekoliko sekundi.',
    },
    empty: {
        title: 'Prvo izaberi krov',
        text: 'Klikni svoju zgradu na mapi ili nacrtaj krov, pa se vrati ovdje.',
        action: 'Otvori mapu',
    },
    calculating: {
        title: 'Računam procjenu…',
        steps: [
            'Površina i strana krova',
            'Horizont terena (PVGIS)',
            'Proizvodnja po mjesecima (PVGIS)',
            'Pravila i isplativost',
        ],
        note: 'Obično traje manje od 5 s.',
        /** The subtitle of a roof on a parcel while it is calculated. */
        parcel: (parcelNo: string, municipality: string): string =>
            `Parcela ${parcelNo}, ${municipality}`,
    },
    /** `text` is null where the message of the server is shown instead. */
    failure: {
        unavailable: {
            title: 'Procjena trenutno nije moguća',
            text: 'PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Ništa ne izmišljamo — pokušaj ponovo za nekoliko minuta.',
        },
        throttled: {
            title: 'Previše procjena za kratko vrijeme',
            text: 'Sačekaj minut pa pokušaj ponovo.',
        },
        invalid: { title: 'Provjeri unesene podatke', text: null },
        failed: {
            title: 'Procjena nije stigla',
            text: 'Provjeri vezu sa internetom i pokušaj ponovo.',
        },
        retry,
    },
    sources: { user: 'Tvoj izbor na mapi' },
    result: {
        header: {
            /** `dateTime` as `formatDateTime` prints it: `{date} u {time}`. */
            eyebrow: (dateTime: string): string => `Procjena · ${dateTime}`,
            title: 'Procjena za tvoj krov',
            parcel: (parcelNo: string, cadastralMunicipality: string): string =>
                `Parcela ${parcelNo}, K.O. ${cadastralMunicipality} · `,
            roof: (roofType: string, tilt: string, side: string): string =>
                `${roofType} krov, nagib ${tilt}°, gleda na ${side}`,
            roofTypes: {
                flat: 'ravan',
                mono: 'jednovodni',
                gable: 'dvovodni',
            },
            edit: 'Izmijeni podatke',
        },
        hero: {
            label: 'Preporučena snaga sistema',
            unit: units.kwp,
            note: 'kWp je snaga panela na punom suncu.',
            chips: {
                net_metering: ['neto mjerenje', 'pojednostavljeni postupak'],
                net_billing: ['neto obračun', 'redovni postupak'],
                out_of_scope: ['van obima Voltisa'],
            },
        },
        heroText: {
            /**
             * The size follows the consumption. `consumptionKwh` is null when
             * the user did not enter kWh, `connectionKw` when the connection
             * power limits the system (R3).
             */
            unlimited: (
                consumptionKwh: string | null,
                connectionKw: string | null,
            ): string =>
                'Ovoliki sistem godišnje proizvede otprilike koliko potrošiš' +
                (consumptionKwh === null ? '' : ` (${consumptionKwh} kWh)`) +
                (connectionKw === null
                    ? ''
                    : ` i manji je od tvoje priključne snage (${connectionKw} kW)`) +
                '.',
            roofLimited: 'Snaga je ograničena veličinom krova.',
            connectionLimited: (connectionKw: string): string =>
                `Snaga je ograničena tvojom priključnom snagom (${connectionKw} kW).`,
            chosen: 'Ovo je snaga koju si sam izabrao.',
            netMetering:
                'Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.',
            outOfScope: 'Ovaj sistem je van obima Voltisa.',
        },
        tiles: {
            production: {
                label: 'Godišnja proizvodnja',
                unit: units.kwh,
                caption: (specificYield: string): string =>
                    `${specificYield} kWh po kWp panela`,
            },
            investment: {
                label: 'Investicija',
                unit: units.eur,
                caption: (pricePerKwp: string): string =>
                    `oko ${pricePerKwp} €/kWp`,
                missing: 'čeka cijenu',
            },
            savings: {
                label: 'Godišnja ušteda',
                unit: units.eur,
                caption: 'sa PDV-om',
                missing: 'čeka potvrdu tarife',
            },
            payback: {
                label: 'Rok povrata',
                unit: units.years,
                caption: 'investicija ÷ ušteda',
                missing: 'zavisi od uštede',
            },
            co2: {
                label: 'Ušteda CO₂',
                unit: units.kgPerYear,
                caption: (factor: string): string =>
                    `faktor ${factor} kg po kWh`,
            },
            outsideMontenegro: 'ne važi van Crne Gore',
        },
        variants: {
            title: 'Istočna i zapadna varijanta',
            sides: { istok: 'Istok', zapad: 'Zapad' },
            kwhYear: (kwh: string): string => `${kwh} kWh godišnje`,
        },
        chart: {
            title: 'Proizvodnja po mjesecima',
            subtitle: 'kWh · klimatski prosjek 2005–2023',
            packNote: 'Ovih 12 vrijednosti ide i u CEDIS obrazac 153-DEV-001.',
        },
        rules: {
            title: (kwp: string): string => `Zašto ${kwp} kWp?`,
            subtitle: 'Aktivirana pravila ekspertnog sistema',
            status: {
                fired: 'aktivirano',
                not_fired: 'nije aktivirano',
                pending: awaitingParameter,
            },
            /** `pending` for a rule that could not be evaluated yet. */
            basis: (basis: string, pending: boolean): string =>
                `Osnov · ${basis}` + (pending ? ` · ${awaitingParameter}` : ''),
            showAll: (count: number): string => `Prikaži svih ${count} pravila`,
            showLess: 'Prikaži manje',
            warnings: 'Upozorenja',
        },
        next: {
            save: {
                title: saveAndFollow,
                text: 'Prijava emailom, bez lozinke. Svaki dan poredimo očekivano, izmjereno i stvarno.',
                action: saveAndFollow,
                saving: 'Čuvam…',
                error: 'Krov nije sačuvan. Pokušaj ponovo.',
            },
            pack: {
                title: preparePack,
                text: 'Obrasci 153-DEV-001, 153-DEV-002 i Prilog 1, popunjeni tehničkim podacima ovog krova.',
                action: preparePack,
            },
            /** The text is the explanation of rule R12 from the response. */
            shared: { title: 'Zgrada sa više stanova' },
        },
        stale: {
            title: 'PVGIS trenutno ne odgovara',
            /** `dateTime` as `formatDateTime` prints it: `{date} u {time}`. */
            text: (dateTime: string): string =>
                `Prikazujemo posljednju sačuvanu procjenu od ${dateTime}. Ništa ne izmišljamo.`,
            retry,
        },
        notFound: {
            title: 'Ova procjena nije dostupna',
            text: 'Možda je link pogrešan ili je procjena napravljena u drugom pregledaču.',
            action: 'Nova procjena',
        },
    },
} as const;
