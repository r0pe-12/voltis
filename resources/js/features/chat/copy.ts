/**
 * Every text the guided chat shows the user, in Montenegrin. A text with an
 * inserted value is a function that takes the value already formatted. No
 * text of the chat is written anywhere else.
 */

import { formatCompact } from '@/features/assess';
import type { BillBlock } from '@/features/assess';
import type { RoofType } from '@/features/map/aspect';

export type ChatReply = { value: string; label: string };

export type StaticReplyValue =
    | 'show_map'
    | 'how'
    | 'roof_yes'
    | 'roof_other'
    | 'roof_draw'
    | 'type:flat'
    | 'type:mono'
    | 'type:gable'
    | 'aspect_ok'
    | 'building:house'
    | 'building:apartment_building'
    | 'building:other'
    | 'phases:1'
    | 'phases:3'
    | 'meter_skip'
    | 'kind:bill_monthly_eur'
    | 'kind:kwh_year'
    | 'kind:kwh_monthly'
    | 'discount:no'
    | 'discount:yes'
    | 'open_pack'
    | 'open_result'
    | 'restart'
    | 'retry'
    | 'edit_consumption'
    | 'other_roof'
    | 'continue_map';

const LABELS: Record<StaticReplyValue, string> = {
    show_map: 'Pokaži mi na mapi',
    how: 'Kako ovo radi?',
    roof_yes: 'Da, to je moj krov',
    roof_other: 'Izabraću drugu',
    roof_draw: 'Nacrtaću krov',
    'type:flat': 'Ravan',
    'type:mono': 'Jednovodni',
    'type:gable': 'Dvovodni',
    aspect_ok: 'Da, tako gleda',
    'building:house': 'Porodična kuća',
    'building:apartment_building': 'Stambena zgrada sa više stanova',
    'building:other': 'Drugo',
    'phases:1': 'Monofazni',
    'phases:3': 'Trofazni',
    meter_skip: 'Preskoči',
    'kind:bill_monthly_eur': 'Prosječan mjesečni račun (€)',
    'kind:kwh_year': 'Godišnje (kWh)',
    'kind:kwh_monthly': '12 mjeseci (kWh)',
    'discount:no': 'Ne',
    'discount:yes': 'Da',
    open_pack: 'Pripremi dokumentaciju',
    open_result: 'Otvori cijelu procjenu',
    restart: 'Nova procjena',
    retry: 'Pokušaj ponovo',
    edit_consumption: 'Izmijeni potrošnju',
    other_roof: 'Izaberi drugi krov',
    continue_map: 'Nastavi na mapi',
};

/** Every quick reply with a fixed value. */
export const REPLY = Object.fromEntries(
    Object.entries(LABELS).map(([value, label]) => [value, { value, label }]),
) as Record<StaticReplyValue, ChatReply>;

/** Typed words that also pick a reply, already folded (`foldText`). */
export const REPLY_ALIASES: Partial<Record<StaticReplyValue, string[]>> = {
    roof_yes: ['da', 'jeste'],
    roof_other: ['druga', 'drugu', 'ne'],
    roof_draw: ['nacrtacu', 'nacrtaj', 'crtam'],
    aspect_ok: ['da', 'jeste', 'tako'],
    'type:mono': ['jednovod'],
    'type:gable': ['dvovod'],
    'phases:1': ['mono', '1'],
    'phases:3': ['tro', '3'],
    meter_skip: ['preskoci', 'nemam', 'ne znam'],
    'kind:bill_monthly_eur': ['racun'],
    'kind:kwh_year': ['godisnje'],
    'kind:kwh_monthly': ['12', 'mjesecno'],
    'building:house': ['kuca'],
    'building:apartment_building': ['zgrada', 'stambena'],
    'discount:no': ['nemam'],
};

export const STEP_LABELS = [
    'adresa',
    'krov',
    'priključak',
    'potrošnja',
    'rezultat',
    'dokumentacija',
] as const;

const ROOF_TYPE_NAMES: Record<RoofType, string> = {
    flat: 'ravan',
    mono: 'jednovodni',
    gable: 'dvovodni',
};

const HINT_SOURCES: Record<'emapa' | 'overture', string> = {
    emapa: 'Prema eMapi',
    overture: 'Prema Overture podacima',
};

const ADDRESS_QUESTION = 'Na kojoj adresi je objekat?';

export const CHAT_COPY = {
    header: {
        title: 'Voltis asistent',
        subtitle: (variant: 'hero' | 'sidebar', step: number, label: string) =>
            variant === 'hero'
                ? `vođen razgovor · korak ${step} od 6 · ${label}`
                : `korak ${step} od 6 · ${label}`,
        close: 'Zatvori razgovor',
        progress: (step: number) => `Korak ${step} od 6`,
    },
    composer: {
        label: 'Tvoj odgovor',
        placeholder: {
            address: 'Ulica i broj, mjesto',
            number: 'Upiši broj',
            meter: 'Broj brojila sa računa',
            other: 'Izaberi odgovor ili napiši…',
        },
        send: 'Pošalji',
        heroNote: 'Odgovori dolaze iz proračuna i propisa, ne iz nagađanja.',
        typing: 'Voltis piše…',
        continueMap: 'Nastavi na mapi',
        log: 'Razgovor',
    },
    greeting: `Zdravo! Za dva minuta procijenićemo koliko struje može dati tvoj krov. ${ADDRESS_QUESTION}`,
    how: `Pitam te nekoliko stvari: adresu, krov, priključak i potrošnju. Brojeve računamo iz javnih podataka o suncu i iz pravila iz zakona, ne iz nagađanja. Na kraju dobiješ procjenu i, ako važi za tvoj krov, papire za CEDIS. ${ADDRESS_QUESTION}`,
    address: {
        short: 'Upiši bar 3 slova adrese.',
        several: 'Našao sam više mjesta. Koje je tvoje?',
        noneOfThem: {
            value: 'show_map',
            label: 'Nijedno — pokaži mapu',
        } satisfies ChatReply,
        none: (query: string) =>
            `Nisam našao „${query}". Probaj ulicu i broj sa mjestom ili izaberi zgradu na mapi.`,
        throttled:
            'Previše pretraga u kratkom roku. Sačekaj minut pa pokušaj ponovo.',
        failed: 'Pretraga adrese trenutno ne radi. Izaberi zgradu na mapi.',
    },
    roof: {
        found: (parcelNo: string | null) =>
            parcelNo === null
                ? 'Našao sam tu adresu i istakao najbližu zgradu na mapi. Je li ovo tvoj krov?'
                : `Našao sam tu adresu i istakao najbližu zgradu na mapi (parcela ${parcelNo}). Je li ovo tvoj krov?`,
        missing:
            'Na toj adresi na mapi nema ucrtane zgrade. Klikni svoju zgradu na mapi ili nacrtaj krov.',
        throttled:
            'Previše zahtjeva u kratkom roku. Sačekaj minut pa klikni svoju zgradu na mapi.',
        failed: 'Zgrada trenutno ne može da se učita. Klikni je na mapi ili nacrtaj krov.',
        pickMap: 'Klikni svoju zgradu na mapi. Ako je nema, nacrtaj krov.',
        draw: 'Klikni uglove krova redom na mapi. Klik na prvo tjeme zatvara oblik.',
        fromMapBuilding: 'Uzimam zgradu sa mape.',
        fromMapDrawn: 'Uzimam krov nacrtan na mapi.',
        changed: 'Na mapi je izabrana druga zgrada. Nastavljam sa njom.',
    },
    roofCard: {
        area: 'Površina krova',
        aspect: 'Strana krova',
    },
    roofType: {
        ask: (
            afterYes: boolean,
            hint: { type: RoofType; src: 'emapa' | 'overture' } | null,
        ) =>
            `${afterYes ? 'Odlično. ' : ''}Kakav je krov? Strelicu na mapi možeš okrenuti ako ne gleda na pravu stranu.${
                hint === null
                    ? ''
                    : ` ${HINT_SOURCES[hint.src]} je ${ROOF_TYPE_NAMES[hint.type]}.`
            }`,
    },
    roofAspect: {
        ask: (label: string, deg: number) =>
            `Strelica na mapi pokazuje da krov gleda na ${label} (${deg}°). Je li tako? Ako nije, okreni strelicu na mapi, pa potvrdi.`,
    },
    buildingType: 'Kakav je objekat?',
    phases: 'Sad priključak. Je li monofazni ili trofazni? Piše na računu ili na brojilu.',
    connection: {
        ask: 'Kolika je priključna snaga u kW? Piše na računu.',
        invalid: 'Upiši priključnu snagu u kW, broj veći od 0.',
    },
    meter: {
        ask: 'Koji je broj brojila sa računa? Treba za papire za CEDIS i ostaje samo u ovom pregledaču.',
        invalid: 'Upiši broj brojila (najviše 40 znakova) ili preskoči.',
    },
    consumptionKind: {
        ask: (block: BillBlock | null) => {
            const ask = 'Koliko struje trošiš? Izaberi kako ćeš upisati.';

            if (block === null) {
                return ask;
            }

            return block.kind === 'connection'
                ? `${ask} Za priključke iznad ${formatCompact(block.maxKw, 1)} kW račun još ne pretvaramo u kWh. Upiši potrošnju u kWh.`
                : `${ask} Iznos računa još ne možemo pretvoriti u kWh jer tarife čekaju potvrdu, pa upiši kWh.`;
        },
    },
    consumptionValue: {
        ask: {
            kwh_year:
                'Koliko kWh potrošiš godišnje? Zbir 12 računa ili podatak sa godišnjeg obračuna.',
            bill_monthly_eur:
                'Koliki je prosječan mjesečni račun u eurima, sa PDV-om?',
            kwh_monthly:
                'Upiši kWh sa 12 posljednjih računa, od januara do decembra, odvojeno razmakom.',
        },
        invalid: {
            kwh_year: 'Upiši godišnju potrošnju u kWh, broj veći od 0.',
            bill_monthly_eur: 'Upiši iznos računa u eurima, broj veći od 0.',
            kwh_monthly:
                'Upiši 12 brojeva odvojenih razmakom; zbir mora biti veći od 0.',
        },
    },
    discount: 'Imaš li popust na struju?',
    assessing: 'Računam procjenu. Obično traje manje od 5 s.',
    result: {
        text: (kwp: string, staleDate: string | null) =>
            `Preporučujem sistem od ${kwp} kWp.${
                staleDate === null
                    ? ''
                    : ` PVGIS trenutno ne odgovara; ovo je posljednja sačuvana procjena od ${staleDate}.`
            }`,
        power: 'Preporučena snaga',
        kwpNote: 'kWp je snaga panela na punom suncu.',
        why: (kwp: string) => `Zašto ${kwp} kWp?`,
        warnings: 'Upozorenja',
        unit: 'kWp',
    },
    pack: {
        offer: 'Za ovaj krov mogu pripremiti papire za CEDIS: obrasce 153-DEV-001, 153-DEV-002 i Prilog 1, popunjene tehničkim podacima. Lične podatke upisuješ samo u pregledaču.',
        refused: (ruleId: string | null, explanation: string | null) =>
            `Papire za CEDIS ne pripremam automatski za ovaj krov.${
                ruleId === null || explanation === null
                    ? ''
                    : ` Razlog (pravilo ${ruleId}): ${explanation}`
            }`,
    },
    failure: {
        unavailable:
            'PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Ništa ne izmišljamo — pokušaj ponovo za nekoliko minuta.',
        throttled:
            'Previše procjena za kratko vrijeme. Sačekaj minut pa pokušaj ponovo.',
        failed: 'Procjena nije stigla. Provjeri vezu sa internetom i pokušaj ponovo.',
    },
    notUnderstood: 'Nisam razumio. Izaberi jedan od ponuđenih odgovora.',
} as const;
