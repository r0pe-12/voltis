# Tok `cedis-pack` — paket dokumenata za CEDIS — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Stranica `/dokumentacija/{assessment}` (čarobnjak Uslovi → Tehnički podaci → Lični podaci → Preuzimanje) koja u pregledaču pravi ZIP sa pet PDF-ova (153-DEV-001, 153-DEV-002, Prilog 1, nacrt dopisa za prijavu građenja, koraci i rokovi), plus `GET/POST/PATCH /api/packs*` koji čuvaju samo napredak koraka, bez ličnih podataka.

**Architecture:** Server daje samo tehnička polja (`GET /api/assessments/{id}/pack`, tok `pvgis-assess`) i čuva zapis paketa (`document_packs`: `assessment_id`, `step_status`, `dates`). Sve ostalo je u `resources/js/features/pack/`: čista logika (uslovi, popunjavanje, koraci i rokovi, JMB, nacrt u `localStorage`) sa vitest testovima; PDF ide u dva sloja — `layout*` funkcije prave listu crtačkih operacija (`PdfDoc`) iz podataka i funkcije za mjerenje teksta (testira se bez PDF-a), a `renderPdf` ih crta preko `pdf-lib` sa ugrađenim fontom IBM Plex Sans (`@pdf-lib/fontkit`, zbog č, ć, đ). `buildPack` pravi svih pet PDF-ova i ZIP (`jszip`). Stranica u `resources/js/pages/pack/` samo sklapa korake.

**Tech Stack:** PHP 8.4, Laravel 13 (Form Request, session auth), Pest 5; React 19, TypeScript, Inertia 3, Wayfinder, Tailwind v4 (tokeni Faze A), shadcn, `motion`, `pdf-lib`, `@pdf-lib/fontkit`, `jszip`, `date-fns`, vitest + jsdom + `@testing-library/react` + `@testing-library/jest-dom` (setup Faze A).

**Spec:** `docs/SPEC.md` §2 (FR-20, FR-21, „nije u obimu"), §7 (R9–R12), §9 (`document_packs`), §10, §12.1 t. 6, **§13** (cijela), §14, §16 (ručna provjera PDF-a); `docs/superpowers/specs/2026-12-04-voltis-design.md` §6.1, §6.3 (`/api/packs*`), §11 (nacrt samo u `localStorage`), §12.2; original **CEDIS Procedura 153-DEV v1** (SPEC §21, link) — obrasci na str. 10–14 PDF-a, procedura str. 6–7; plan Faze A Task 2 (`resources/js/test/setup.ts`: jest-dom, `afterEach(cleanup)`, jsdom dodaci), 3 (`document_packs`), 4 (`DocumentPack`, `User::documentPacks`, `AssessmentFactory::showcase()`), 6 (`cedis_decision_days`, `simplified_max_kw`), 9 (rute, `pack/index`, primjeri), 10 (`lib/api` sa `ApiError(status, message, errors)`, `lib/format`, `SourceBadge`, layout, `PackStepStatus`, `Sourced<T | null>`, `useChatStore`); odluke pregleda `docs/superpowers/plans/review/2026-12-04-odluke.md` (red `cedis-pack`); plan `2026-12-04-tok-pvgis-assess.md` ZIU-3 i Task 7 (oblik `pack.json`, potvrdio orkestrator 4.12.); dizajn `docs/design/export/dokumentacija-cedis-{1440,390}.png`, „korak postupka" u `ds-komponente.png`, `docs/design/MOTION.md` §3.5, §4, `docs/design/tokens.json`, `docs/design/data/real-data.json`.

## Zahtjev za izmjenu ugovora — riješeno

Orkestrator je prihvatio sve tri tačke i upisao ih u Fazu A i README. Plan prati upisano stanje:

1. **Vlasništvo:** toku pripadaju i `app/Http/Requests/Packs/` (Form Request) i `app/Services/Packs/` (`PackStep`, `PackRecordPresenter`).
2. **`pack-record.json`, `packs.json` i TS tipovi** (Faza A Task 9 Step 2 i Task 10) su ovakvi:

   ```jsonc
   // pack-record.json — ključevi step_status i dates su uvijek svih 7, ovim redom
   {
     "id": 1,
     "assessment_id": "9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10",
     "step_status": { "submit_request": "todo", "technical_conditions": "todo", "building_notice": "todo",
                      "installation": "todo", "completion_notice": "todo", "cedis_inspection": "todo", "supply_contract": "todo" },
     "dates": { "submit_request": null, "technical_conditions": null, "building_notice": null,
                "installation": null, "completion_notice": null, "cedis_inspection": null, "supply_contract": null },
     "created_at": "2026-12-04T10:00:00Z",
     "updated_at": "2026-12-04T10:00:00Z"
   }
   // packs.json
   { "packs": [ /* jedan pack-record */ ] }
   ```

   ```ts
   type PackStepKey = 'submit_request' | 'technical_conditions' | 'building_notice' | 'installation'
     | 'completion_notice' | 'cedis_inspection' | 'supply_contract';
   type PackStepStatus = 'todo' | 'done';
   type PackRecord = { id: number; assessment_id: string; step_status: Record<PackStepKey, PackStepStatus>;
     dates: Record<PackStepKey, string | null>; created_at: string; updated_at: string };   // dates: 'YYYY-MM-DD'
   type PacksResponse = { packs: PackRecord[] };
   type PackStoreRequest = { assessment_id: string };
   type PackUpdateRequest = { step_status?: Partial<Record<PackStepKey, PackStepStatus>>;
     dates?: Partial<Record<PackStepKey, string | null>> };
   ```

   `PackStepStatus` i ostali tipovi su u `resources/js/types/contracts.ts` (Faza A Task 10); tok ih samo uvozi. Primjeri nose stvarni ishod tek napravljenog zapisa. Po semantici `expectMatchesContract` (odluka B5) `step_status` i `dates` su rječnici sa dinamičkim ključevima, pa se poredi samo oblik vrijednosti; `null` u primjeru dozvoljava i string, pa isti primjer važi za tek napravljen i za ažuriran zapis. Pravilo nizova (svaki element niza u odgovoru mora odgovarati obliku bar jednog elementa niza u primjeru): `packs.json` ima jedan element sa svim `dates` `null`, a on pokriva i zapis sa upisanim datumima; nijedno drugo polje zapisa ne može biti `null`, pa drugi element nije potreban. Priprema ugovornih testova (Faza A Task 9 Step 3): `actingAs(User::factory()->create())`; procjena `Assessment::factory()->showcase()->create()` (oblik `rules_fired` je onaj iz plana `pvgis-assess`, odluka M3; showcase ima `rules_fired.pack_eligible === true`); store = `POST /api/packs {assessment_id}`; index = isti POST pa `GET /api/packs`; update = isti POST pa `PATCH /api/packs/{id}` sa `{"step_status": {"submit_request": "done"}, "dates": {"submit_request": "2026-12-04"}}`.
3. **`@pdf-lib/fontkit`** je instaliran u Fazi A: standardni `pdf-lib` fontovi su WinAnsi i ne mogu ispisati č, ć, đ, Č, Ć, Đ, pa se TTF font ugrađuje preko `registerFontkit`.

Uz to: oblik `pack.json` je ZIU-3 iz plana `pvgis-assess` (potvrdio orkestrator); granica `simplified_max_kw` dolazi iz postojećeg `GET /api/parameters`.

## Odluke ovog plana

- **Koraci (FR-21)** imaju stalne ključeve (`PackStep` na serveru, `PACK_STEPS` u TS-u, isti redosljed kao SPEC §13.5). `dates[k]` je dan kad je korak urađen (za 1, 3 i 5: dan predaje). Rok koraka 2 = `dates.submit_request + cedis_decision_days` (4.12.2026. + 30 = 3.1.2027., kao u `ds-komponente.png`). Ostali rokovi su tekst zakona, ne računaju se.
- **Napredak:** prijavljen korisnik → server (`/api/packs*`; zapis se pravi pri prvoj promjeni); gost (`GET /api/packs` = 401) → `localStorage` `voltis-pack-progress:<assessmentId>`. **Email podsjetnici izostaju — odluka tima 4.12.2026.** (FR-21 ih pominje, a SPEC §13.5 ih zove opcionim; traže posao, mail i raspored drugih vlasnika). UI umjesto toga pokazuje rok uz sljedeći korak.
- **Lični podaci** žive samo u React stanju i, ako je štiklirano „Sačuvaj nacrt", u `localStorage` `voltis-pack-draft:<assessmentId>` **bez JMB-a**. Nikad u `sessionStorage`, API-ju, konzoli ni metapodacima PDF-a.
- **Odstupanja od ekrana** (zbog obrazaca): ime je u tri polja (Prezime · Ime oca · Ime), jer 001 traži „Prezime, ime oca i ime", a 002 „Ime, Ime oca i prezime"; adresa stanovanja i adresa objekta su po četiri polja (Ulica · Broj · Poštanski broj · Mjesto), jer ih 002 traži razdvojene; „Mjesto i datum" su dva polja (001: „U ___, dana ___ godine"); dodato „Broj obračunskog mjernog mjesta" (002 III) i „E-mail" (002 I).
- **Ništa se ne izmišlja:** prazno polje u PDF-u je linija za ručni unos (u tabeli generatora `---` kao u originalu). Instalisana snaga u 002 je u kVA, pa se puni samo iz `Sng` koji upiše korisnik/izvođač, nikad iz kW.
- **PDF ne nosi CEDIS logo** (slika se ne kopira); lijeva ćelija zaglavlja je tekst `CEDIS`. Očigledne greške originala se ne prepisuju: „Prezime, ime oca i korisnika" → `Prezime, ime oca i ime`, „(potpis ovlašćenog i)" → `(potpis ovlašćenog lica)`, „Puni Adresa objekta koji se priključuje naziv i sjedište…" → `Puni naziv i sjedište…`, „Strana 1 od 1" → stvarni broj strana.
- **Font:** IBM Plex Sans Regular i SemiBold TTF (OFL 1.1), jednom preuzeti u repo (`features/pack/fonts/`, Task 6 Step 1), bez provjere veličine u bajtovima. `@fontsource/ibm-plex-sans` iz Faze A se ne koristi za PDF: nosi samo WOFF/WOFF2 isječene po pismu (latin, latin-ext, greek), a PDF traži jedan fajl sa svim slovima. Font se učitava lijeno (Vite `?url`) tek pri pravljenju PDF-a. Test (Task 6) provjerava da oba fajla imaju č ć đ š ž Č Ć Đ Š Ž φ „ “ ” – · ≤ °. Font nema □ ☐ ☒, pa se kućice crtaju.
- **K.O. i mjesto iz eMape** dolaze i velikim slovima (`PODGORICA III`). Tok ih prikazuje i upisuje u PDF kroz svoj `formatPlaceName` (isto pravilo kao `map`: sav tekst velikim slovima → svaka riječ veliko prvo slovo, rimski brojevi ostaju; inače bez promjene).
- **Datum „provjereno" u podnožju** je dan ručnog poređenja obrazaca sa originalom (Task 8 Step 5). Do tada je `FORMS_CHECKED_ON = null` i podnožje nema „provjereno …".

## Dopuna orkestratora (4.12.)

- Broj brojila iz razgovora sa asistentom je u `useChatStore.getState().context.meterNumber`: `string` (`''` = preskočeno) ili `null`/nema ključa (nije pitano). `chatMeterNumber(context)` ga svodi na `string | null`, a `prefillForm` ga upisuje kao početnu vrijednost polja „Broj brojila" (Task 4, test u Task 4 i Task 11). Nacrt iz `localStorage` ima prednost (sadrži posljednji unos korisnika).

## Ispravke po pregledu (4.12.)

| Nalaz | Ispravka u ovom planu |
|---|---|
| B2 | Nema `features/pack/test/dom.ts`; jest-dom, `afterEach(cleanup)` i jsdom dodatke daje `resources/js/test/setup.ts` Faze A. |
| M3, B6 | Priprema ugovornih testova i `PackFixtures` koriste `Assessment::factory()->showcase()`; nema ručno napisanog `rules_fired`. |
| M4 | `PackStepStatus` i `Sourced<T \| null>` iz `@/types/contracts`; Task 1 ih provjerava. |
| M12 | `chatMeterNumber` + treći argument `prefillForm`; testovi u Task 4 i Task 11. |
| FR-21 | Email podsjetnici izostaju: odluka tima. |
| MINOR | `DeepPartial` u `features/pack/test/fixtures.ts`; „provjereno" tek poslije ručnog poređenja; fontovi jednom u repo bez provjere bajtova (test pokrivenosti slova); `formatPlaceName` za K.O. i mjesto. |

## Global Constraints

- Tok mijenja samo `resources/js/pages/pack/`, `resources/js/features/pack/`, `app/Http/Controllers/Api/Packs/`, `routes/api/packs.php`, `tests/Feature/Packs/`, `app/Http/Requests/Packs/`, `app/Services/Packs/`. Izuzetak (README pravilo 6): skidanje `->skip('tok: cedis-pack')` u `tests/Feature/Contract/`. `resources/js/{types,fixtures,stores,lib,components,layouts}/`, `app.tsx`, `app.css`, `vite.config.ts`, `package.json`, modeli, migracije, seed-ovi i `routes/web/` se samo čitaju; potrebna izmjena → `hc send t151`.
- Prije koda aktiviraj skill-ove `inertia-react-development`, `wayfinder-development`, `tailwindcss-development`, `laravel-best-practices`, `testing-best-practices`.
- **Privatnost (SPEC §13, §14, NFR-6):** JMB, prezime, ime, ime oca, adresa stanovanja, telefon i e-mail iz forme ne napuštaju pregledač. Server prima samo `assessment_id`, `step_status`, `dates` i sve ostale ključeve ignoriše (`$request->validated()`).
- **Nema konstanti ni izmišljenih vrijednosti:** granica 16 kW = `simplified_max_kw` iz `GET /api/parameters` (bez odgovora: tekst bez broja); rok CEDIS-a = `pack.cedis_decision_days`; snaga, proizvodnja, lokacija i parcela iz `pack.json`. Stalni tekst obrazaca i zakona (sunce, g) fotogeni sa invertorom, paralelan rad, 0,4 kV, članovi, „3 dana", „30 dana (čl. 74a)") je tekst, ne parametar. Dimenzije stranice i slova su UI konstante.
- Tekst za korisnike tačno kao u sekciji **Tekstovi** (sve u `features/pack/copy.ts`); tekst PDF-a tačno kao u sekciji **Obrasci** (u `features/pack/pdf/forms/*`). Crnogorski, ijekavica; kod na engleskom.
- Formati: kW `formatKw` (3,9; 11), kWh i cijeli brojevi `formatNumber` iz `@/lib/format` (4.994), datumi `formatDotDate` (4.12.2026., kao na ekranu).
- Pregledač zove samo naš API kroz `@/lib/api` (`apiGet`, `apiPost`, `apiPatch`); URL-ovi iz Wayfinder-a (`pack`, `api.assessments.pack`, `api.parameters`, `api.packs.index|store|update`, `assess.result`, `map`, `login` — tačni uvozi po Task 1). Jedini drugi `fetch` su fontovi sa našeg domena.
- Samo Tailwind klase iz tokena Faze A (bez heks boja). Kretanje po MOTION §3.5; uz `prefers-reduced-motion` bez animacija. Responzivno po okvirima 1440 i 390; mete dodira ≥ 44 px; svako polje ima `<label>`, greške preko `aria-describedby`.
- Testovi ne idu na mrežu: Pest `Http::preventStrayRequests()`; vitest mockuje `@/lib/api` (`vi.mock('@/lib/api', async (importOriginal) => ({ ...(await importOriginal()), apiGet: vi.fn(), apiPost: vi.fn(), apiPatch: vi.fn() }))`, da `ApiError` ostane prava klasa: `new ApiError(404, 'Not Found')`) i `@inertiajs/react` `router` (`vi.mock`); fontovi u testovima se čitaju sa diska. jest-dom matcher-i, `afterEach(cleanup)` i jsdom dodaci (`ResizeObserver`, `IntersectionObserver`, `matchMedia`, pointer capture, `scrollIntoView`) dolaze iz `resources/js/test/setup.ts` Faze A; tok ne pravi svoje dodatke i ne uvozi test fajlove drugih tokova. `useChatStore` se u testovima postavlja sa `useChatStore.setState(...)` i vraća sa `useChatStore.getState().reset()` u `afterEach`.
- PHP: vitičaste zagrade, promovisani konstruktori, eksplicitni tipovi, PHPDoc oblici nizova, `final` klase; model se upisuje preko `forceFill(...)->save()`; `vendor/bin/pint --dirty --format agent` prije svakog commita.

## Review Focus

1. **Lični podaci odu sa uređaja** (JMB u nacrtu, ime u API pozivu, ključ `jmb` poslat serveru). → Task 2, 3 (server ignoriše i ne čuva), Task 5 (nacrt bez JMB-a), Task 12 (cijela stranica: nijedan API poziv ni `localStorage` ne sadrži JMB).
2. **Slova č ć đ Đ, navodnici „ “ i φ u PDF-u** — PDF se pravi bez izuzetka i sa ugrađenim podskupom fonta. → Task 6.
3. **Dugačke vrijednosti** (ulica od 120 znakova, naziv izvođača, 5-cifreni mjesečni kWh) — tekst se prelama unutar ćelije i margina, nikad ne izlazi sa strane i ne siječe se bez traga. → Task 6, Task 7.
4. **Nepoznata polja** (`location`, `parcel_no` `null`, prazna forma) — PDF ima prazne linije, nikad `null`, `undefined`, `NaN` ni `0`. → Task 7, Task 8.
5. **Direktan link na procjenu bez paketa** (> 16 kW, snaga iznad priključka, zgrada sa više stanova, van CG, nepostojeći ili neispravan UUID) — objašnjenje na crnogorskom i dugme nazad, bez forme i bez dugmeta za PDF. → Task 10.

---

## Tekstovi (`features/pack/copy.ts`)

`{x}` je umetnuta vrijednost.

| Ključ | Tekst |
|---|---|
| `header` | nadnaslov `Paket za CEDIS · do {16} kW` (CSS `uppercase`; bez parametra `Paket za CEDIS`); naslov `Dokumentacija za priključenje`; podnaslov `Pojednostavljeni postupak za kupca-proizvođača · Procedura 153-DEV v1 (25.09.2025.)`; `<Head>` `Dokumentacija za priključenje · Voltis` |
| `stepper` | `Uslovi` · `Tehnički podaci` · `Lični podaci` · `Preuzimanje` |
| `privacy` | `Ovi podaci ne idu na server` / `JMB, ime, ime oca, adresa stanovanja i telefon ostaju u tvom pregledaču. PDF se pravi na ovom uređaju. Ako sačuvaš nacrt, čuva se sve osim JMB-a.` |
| `conditions` | naslov `Da li paket važi za tvoj krov?`; provjere `Objekat je u Crnoj Gori`, `Snaga {3,9} kW je do {16} kW: pojednostavljeni postupak` (bez parametra `Snaga {3,9} kW je u granici pojednostavljenog postupka`), `Snaga ne prelazi priključnu snagu ({11} kW)`, `Objekat nije zgrada sa više stanova`; monofazni: `Priključak je monofazni: za priključak koji nije trofazni granica važi kao „ekvivalentna snaga". Provjeri sa CEDIS-om prije predaje (Zakon o OIE čl. 62 st. 4).`; sadržaj: `Paket čine Zahtjev 153-DEV-001, Obavještenje 153-DEV-002, Prilog 1 (izjava izvođača), nacrt dopisa za prijavu građenja i lista koraka. Sve se pravi u ovom pregledaču.` |
| `blocked` | naslov `Za ovaj krov Voltis ne pravi paket`; razlozi: `noPower` `Za ovu procjenu nema preporučene snage, pa nema ni paketa.`; `outside` `Objekat nije u Crnoj Gori, pa CEDIS postupak ne važi.`; `apartment` `Za zgradu sa više stanova potrebno je zajedničko djelovanje kupaca-proizvođača (ugovor članova, zastupnik), pa se paket ne pravi automatski (Pravilnik od 3.6.2026, čl. 9, 20–22).`; `overConnection` `Snaga {12} kW prelazi priključnu snagu {11} kW (Zakon o OIE čl. 62 st. 1). Smanji snagu u procjeni.`; `overSimplified` `Snaga {20} kW je iznad granice pojednostavljenog postupka{ od 16 kW}: važi redovni postupak, za koji Voltis ne pravi paket.`; `generic` `Uslovi za pojednostavljeni postupak nijesu ispunjeni.`; dugme `Nazad na procjenu` |
| `notFound` / `failed` | `Procjena nije pronađena` / `Link je možda pogrešan. Napravi novu procjenu pa pripremi dokumentaciju.` / `Nova procjena`; `Podaci paketa nijesu stigli` / `Provjeri vezu sa internetom i pokušaj ponovo.` / `Pokušaj ponovo` |
| `technical` | naslov `Tehnički podaci` / `Polja obrasca koja Voltis ne zna. Ako ih nemaš, ostavi prazno: u PDF-u ostaje linija za ručni unos.`; `Tip objekta`; `Parcela br.`; `Katastarska opština (K.O.)`; kartica `Generator (invertor)` / `Popunjava izvođač, iz deklaracije invertora.`: `Broj generatora`, `Prividna snaga Sng (kVA)`, `Aktivna snaga Png (kW)`, `Nazivni napon Ung (kV)`, `Nazivna struja Ing (A)`, `Faktor snage cos φ`, `Nazivna frekvencija (Hz)`, `Sertifikat usklađenosti MEST EN 50549-1`; `Upravljanje pretvaračem`: `vođeno preko mreže` · `sopstveno vođenje` · `ne znam još`; kartica `Izvođač i tehnički uslovi` / `Za Prilog 1 i obavještenje 002. Popuni kad ih imaš.`: `Naziv izvođača (privredno društvo)`, `Broj tehničkih uslova CEDIS-a`, `Datum tehničkih uslova`, `Naziv elektrane`, `Namjena objekta` |
| `personal` | `Podnosilac zahtjeva (fizičko lice)` / `Kao u ličnoj karti. Polja prate obrazac 153-DEV-001.`; `Prezime`, `Ime oca`, `Ime`; `JMB` / `13 cifara. Ne čuva se ni u nacrtu.`; `Adresa stanovanja`; `Adresa objekta` / `Lokacija i parcela preuzete iz eMape. Dopuni ulicu i broj.` (bez eMape: `Dopuni adresu objekta.`); adresa: `Ulica`, `Broj`, `Poštanski broj`, `Mjesto`; `Kontakt telefon`; `E-mail` / `Za obavještenje 002.`; greške `JMB nije ispravan: provjeri cifre.`, `Poštanski broj ima 5 cifara.`, `E-mail adresa nije ispravna.` |
| `connection` | `Priključak i datumi`; `Broj brojila` / `Sa računa za struju.`; `Broj obračunskog mjernog mjesta` / `Sa računa za struju; ide u obavještenje 002.`; `Planirano priključenje` / `Prijedlog: za dva mjeseca.`; `Mjesto i datum`: `Mjesto`, `Datum`; `Sačuvaj nacrt na ovom uređaju (bez JMB-a)` |
| `buttons` | `Nazad`, `Dalje`, `Napravi PDF-ove` (u toku `Pravim PDF-ove…`) |
| `prefilled` | `Voltis je već popunio`: `Instalisana snaga` `{3,9} kW`; `Primarna energija` `sunce`; `Vrsta generatora` `fotonaponski, sa invertorom` (390: `fotonaponski`); `Način rada` `paralelno sa mrežom`; `Naponski nivo priključka` `0,4 kV`; `Godišnja proizvodnja` `{4.994} kWh`; `Proizvodnja po mjesecima` (390: `Po mjesecima`) `12 vrijednosti`; `Parcela` `{2090/144}, K.O. {Podgorica III}` (samo kad je poznata) |
| `steps` | `Koraci i rokovi` / `Predaja je lično, na arhivi CEDIS-a. Voltis ne predaje papire umjesto tebe.`; koraci 1–7: `Predaja zahtjeva 001 na arhivi CEDIS-a` / `Dopuna u roku od 3 dana ako nešto fali.`; `CEDIS izdaje tehničke uslove ili odbija` / `Najkasnije {30} dana.`; `Prijava građenja opštini (komunalna inspekcija)` / `Postupak najviše 30 dana (čl. 74a).`; `Ugradnja (izvođač)` / `Specifikacija iz procjene: {3,9} kWp.`; `Obavještenje 002 + prilozi CEDIS-u` / `Atest o ispravnosti instalacija (čl. 61 st. 2).`; `CEDIS pregled, brojilo, Ugovor o priključenju` / `Potpis.`; `Ugovor o kupoprodaji sa snabdjevačem` / `Neto mjerenje; godišnje poravnanje 1. aprila.`; oznake `sljedeći korak`, `rok: {3.1.2027.}`, `predato: {datum}` (koraci 1, 3, 5), `urađeno: {datum}` (ostali); dugmad `Označi kao urađeno`, `Poništi`; polje `Datum`; gost `Napredak se pamti samo na ovom uređaju. Prijavi se da ga Voltis čuva uz tvoj nalog.` + link `Prijava`; prijavljen `Napredak se čuva uz tvoj nalog, bez ličnih podataka.`; greška `Napredak nije sačuvan. Pokušaj ponovo.` |
| `download` | `Paket je spreman` / `Odštampaj, potpiši i predaj lično. Prilozi koje traži CEDIS nijesu dio paketa.`; dokumenti: `Zahtjev za izdavanje tehničkih uslova (153-DEV-001)`, `Obavještenje o ispunjenosti tehničkih uslova (153-DEV-002)`, `Prilog 1: izjava izvođača`, `Dopis za prijavu građenja (nacrt)`, `Koraci i rokovi`; stanja `Pravim…`, `Gotovo`; dugme `Preuzmi paket (ZIP)`, po dokumentu `PDF`; `Uz zahtjev 001 ponesi:` `Ovjerenu jednopolnu šemu priključenja (projektant ili izvođač)`, `Originalan list nepokretnosti, ne stariji od 1 mjeseca`; greška `PDF-ovi nijesu napravljeni. Pokušaj ponovo.`; dugme `Izmijeni podatke` (nazad na korak 3) |
| `months` | `januar`, `februar`, `mart`, `april`, `maj`, `jun`, `jul`, `avgust`, `septembar`, `oktobar`, `novembar`, `decembar` |
| `footer` | `Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); provjereno {4.12.2026.}; nije pravni savjet.` (ispod forme i u podnožju svakog PDF-a; `{datum}` = `formatDotDate(FORMS_CHECKED_ON)`, dan kad su obrasci ručno upoređeni sa originalom; dok je `FORMS_CHECKED_ON` `null`: `Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); nije pravni savjet.`; mijenja se samo poslije nove ručne provjere) |

## Obrasci (raspored = original 153-DEV v1, str. 10–14)

Stalni tekst je tačno ovakav; `‹x›` je vrijednost (prazno → linija). Svaki PDF: A4, zaglavlje na svakoj strani, podnožje `footer` na svakoj strani.

**153-DEV-001** (`form-001.ts`; zaglavlje: `CEDIS` | `Zahtjev za izdavanje tehničkih uslova za priključenje elektrane na distributivni sistem električne energije` | `Oznaka: 153-DEV-001` / `Verzija: 1` / `Strana n od N`):
1. `Broj:` linija; `Od:` linija `godine` (popunjava CEDIS).
2. `Na osnovu člana 62 Zakona o korišćenju energije iz obnovljivih izvora („Službeni list Crne Gore", broj 082/24 od 23.08.2024. godine), podnosim` + podebljano `Zahtjev za priključenje elektrane na distributivni sistem`.
3. Podebljano `Podaci o elektrani:`, `Osnovni podaci`; tačke: `Tip objekta:` ‹tip›; `Lokacija objekta (mjesto):` ‹location›; `Korišćena primarna energija (voda, vjetar, sunce, biomasa, otpad itd.):` `sunce`; `Instalisana snaga elektrane:` ‹3,9› `kW`; `Broj brojila preko koga se vrši razmjena električne energije:` ‹brojilo›; `Godišnja proizvodnja elektrane:` ‹4.994 kWh›.
4. Tabela: lijeva spojena ćelija `Procijenjena godišnja proizvodnja po mjesecima ( kWh )`; red `1`…`6`, red vrijednosti; red `7`…`12`, red vrijednosti.
5. Tačka `Planirano vrijeme priključenja na mrežu:` ‹februar 2027.›.
6. Podebljano `Podaci o generatorima (za više različitih generatora – poseban prilog)`; `Vrsta generatora:` kućice `a) sinhroni`, `b) asinhroni`, `v) invertor`, `g) fotogeni sa invertorom` (štiklirano samo g); `Tehnički podaci za generator:`.
7. Tabela `Podaci o generatoru`: `Broj generatora` ‹n›; `Redni broj` `1 2 3 4`; redovi `Prividna snaga Sng (kVA)`, `Aktivna snaga Png (kW)`, `Nazivni napon Ung (kV)`, `Nazivna struja Ing (A)`, `Faktor snage cos φ`, `Nazivna frekvencija (Hz)` — kolona 1 = unos ili `---`, kolone 2–4 `---`; `Sertifikat usklađenosti standarda MEST EN 50549-1` ‹sertifikat›.
8. `Samo za elektranu na vjetar`: `koeficijent flikera generatora cf1 =`, `koeficijent flikera elektrane cfMEL =`, `maksimalna snaga u trajanju 60 s: Smax` … `kVA`, `struje viših harmonika: poseban prilog` (sve prazno).
9. `Samo za pretvarače`: `upravljanje:` kućice `a) vođeno preko mreže`, `b) sopstveno vođenje` (po izboru; „ne znam još" = obje prazne); `struje viših harmonika: poseban prilog`.
10. Podebljano `Priključenje na elektrodistributivni sistem:`; `Način rada elektrane:` kućice `paralelan rad sa mrežom Operatora distributivnog sistema` (štiklirano), `kombinovani rad (paralelan/ostrvski)` + linija; `Naponski nivo priključka na mrežu` `0,4` `kV`.
11. Podebljano `Priložena dokumentacija:`; `- Ovjerena jednopolna šema priključenja elektrane,`; `- Originalan List nepokretnosti.`
12. Tabela `Podaci o podnosiocu zahtjeva za fizička lica:` (2 kolone): `Prezime, ime oca i ime` ‹Đurović Šćepan Čedo›; `Jedinstveni matični broj` ‹JMB›; `Adresa stanovanja` ‹Ulica Slobode 12, 81000 Podgorica›; `Adresa objekta koji se priključuje` ‹Aerodromska 22, 81000 Podgorica (parcela 2090/144, K.O. Podgorica III)›; `Kontakt telefon` ‹telefon›.
13. Tabela `Podaci o podnosiocu zahtjeva za pravna lica:` (prazna): `Puni naziv i sjedište pravnog lica odnosno preduzetnika`, `Adresa za prijem službene pošte`, `Adresa za obavljanje privredne djelatnosti`, `Ime i prezime odgovornog lica`, `Broj žiro računa i naziv poslovne banke`, `PIB`, `Registracioni broj`, `Kontakt telefon`.
14. `U` ‹mjesto›`,`; `dana` ‹datum› `godine`.

**153-DEV-002** (`form-002.ts`; zaglavlje `CEDIS` | `OBAVJEŠTENJE O ISPUNJENOSTI TEHNIČKIH USLOVA` | `Oznaka: 153-DEV-002` …):
1. `Broj:`, `Od:` … `godine`; `Na osnovu člana 62 Zakona o korišćenju energije iz obnovljivih izvora ("Službeni list Crne Gore", br. 082/24 od 23.08.2024. godine):`; centrirano `dostavljam`.
2. Centrirano podebljano: `Obavještenje o ispunjenosti tehničkih uslova broj` ‹TU broj› `od` ‹TU datum› `i o izgradnji elektrane, u svrhu zaključenja Ugovora o priključenju kupca–proizvođača na distributivni sistem i obavještenja potrebnog da bi se sa izabranim snabdjevačem mogao zaključiti Ugovor o kupoprodaji električne energije`.
3. `I. PODACI O LICU KOJE DOSTAVLJA OBAVJEŠTENJE:`; `( popuniti za fizičko lice )`: `Ime , Ime oca i prezime` ‹Čedo Šćepan Đurović› `JMB:` ‹JMB›; `Adresa:`; `- Mjesto:` ‹› `Poštanski broj:` ‹›; `- Ulica:` ‹› `Broj:` ‹›; `Podaci za kontakt: E-mail:` ‹› `Telefon:` ‹›.
4. `( popuniti za pravno lice )` — sve prazno: `Puni naziv i sjedište pravnog lica odnosno preduzetnika`, `PIB:`, `Registracioni broj`, `Broj žiro računa i naziv poslovne banke`, `Ime i prezime odgovornog lica:`, `Adresa za prijem službene pošte:` (`- Mjesto:` `Poštanski broj:`, `- Ulica:` `Broj:`), `Osoba za kontakt:` `E-mail:` `Telefon:`, `M.P.:`.
5. `zastupan po PUNOMOĆNIKU (ukoliko lice koje dostavlja obavještenje ima punomoćnika)` — prazno: `Ime i prezime:` `JMB:`, `Adresa:` (`- Mjesto:` `Poštanski broj:`, `- Ulica:` `Broj:`), `Podaci za kontakt:E-mail:` `Telefon:`.
6. `II. PODACI O OBJEKTU`: `- Lokacija objekta (mjesto):` ‹location›`, parcela br.` ‹parcela›`, K.O.` ‹K.O.›; `- Korišćena primarna energija (voda, vjetar, sunce, biomasa, otpad, itd. )` `sunce`; `- Instalisana snaga elektrane` ‹Sng› `kVA`; `- Naponski nivo priključka` `0,4` `kV`; `Adresa:` `- Mjesto:`/`Poštanski broj:`, `- Ulica:`/`Broj:` iz adrese objekta.
7. `III. BROJ OBRAČUNSKIH MJERNIH MJESTA ( BROJ MJERNIH UREĐAJA )`: kućica `Obračunsko` ‹broj obračunskog mjernog mjesta› (štiklirana kad je upisan), kućica `Broj` linija, `(upisati broj obračunskog mjernog mjesta)`.
8. Lijevo `Mjesto:` ‹›, `Datum:` ‹›; desno `Podnosilac zahtjeva`, linija, `/potpis**`, `M.P.`, `( za pravna lica )`; `** Svojim potpisom potvrđujem tačnost i potpunost podataka navedenih u ovom Zahtjevu`.
9. Podebljano `OBAVEZNI PRILOZI:` sa 7 praznih kućica: `izvod iz registra sa PIB-om i žiro računom za pravna lica;` · `punomoćje za zastupanje (kada zahtjev podnosi punomoćnik);` · `izjavu ovlašćenog izvođača radova da je elektrana izvedena skladu sa tehničkim propisima, zakonima, i da su izvedeni radovi usklađeni sa tehničkim uslovima za priključenje koje je izdao CEDIS;` · `izvještaj (stručni nalaz) ovlašćene organizacije da predmetne instalacije korisnika sistema ispunjavaju tehničke uslove kojim se obezbjeđuje sigurnost ljudi i imovine;` · `licenca firme izvođača radova i odgovornog izvođača radova;` · `prijavu građenja komunalnom inspektoru lokalne jedinice samouprave;` · `ateste proizvođača opreme;`.

**Prilog 1** (`annex-1.ts`; obično zaglavlje, kao original bez tabele): `Prilog 1:`; linija sa ‹naziv izvođača›, ispod `(naziv privrednog društva, pravnog lica odnosno preduzetnika)`; centrirano podebljano `I Z J A V L J U J E M`; centrirano `DA JE OBJEKAT - ELEKTRANA`; tabela `Naziv:` ‹Fotonaponska elektrana 3,9 kW›, `Lokacija (mjesto):` ‹›, `Katastarska opština i parcela:` ‹Podgorica III, 2090/144›, `Tip objekta:` ‹›, `Namjena objekta:` ‹›, `Korišćena primarna energija:` `sunce`; `I. izgrađen u skladu sa:`; `- Tehničkim uslovima za priključenje elektrane na distributivni sistem električne energije izdatim od strane CEDIS-a broj:` ‹TU broj›`, i da su obezbjeđene sve definisane mjere zaštite u skladu sa definisanim uslovima,`; `- Zakonom, propisima, standardima, tehničkim normativima i normama kvaliteta za ovu vrstu Objekta, te da`; centrirano podebljano `DA NEMA SKRIVENIH MANA I DA JE PODOBAN ZA UPOTREBU`; `Pod krivičnom i materijalnom odgovornošću izjavljujemo da su svi podaci navedeni u ovoj izjavi istiniti.`; dvije linije sa natpisima `(mjesto i datum)` i `(potpis ovlašćenog lica)` (prazne — popunjava izvođač).

**Dopis za prijavu građenja** (`municipal-letter.ts`; obično zaglavlje; gore desno podebljano `NACRT`): blok podnosioca (‹ime i prezime›, ‹adresa stanovanja›, ‹telefon›); `Komunalna inspekcija, Opština` ‹location›; `Predmet: Prijava građenja fotonaponskog sistema na postojećem objektu`; `Na osnovu člana 74a Zakona o izgradnji objekata („Službeni list Crne Gore", br. 114/26), prijavljujem građenje fotonaponskog sistema za proizvodnju električne energije, bez građevinske dozvole.`; `Podaci o objektu:` tabela `Lokacija (mjesto)`, `Adresa objekta`, `Parcela br.`, `Katastarska opština`, `Instalisana snaga sistema` ‹3,9 kW›, `Korišćena primarna energija` `sunce`, `Izvođač radova`; `Uz prijavu prilažem:` `1. Elaborat statičke stabilnosti objekta (licencirani inženjer)`, `2. Dokaz o uslovima priključenja (tehnički uslovi CEDIS-a br.` ‹› `od` ‹›`)`; `Napomena: opštinski obrazac prijave građenja nije pronađen; ovo je nacrt dopisa. Prije predaje provjeri u opštini da li postoji propisani obrazac i dodatni prilozi.`; `U` ‹mjesto›`,` ‹datum›; desno `Podnosilac`, linija, `(potpis)`.

**Koraci i rokovi** (`steps-sheet.ts`; obično zaglavlje): naslov `Koraci i rokovi priključenja`; `Pojednostavljeni postupak za kupca-proizvođača · Procedura 153-DEV v1 (25.09.2025.)`; `Objekat:` ‹Podgorica, parcela 2090/144, K.O. Podgorica III› · `Snaga:` ‹3,9 kW›; tabela `#` | `Korak` | `Rok ili napomena` | `Stanje` sa 7 koraka iz `steps` (stanje: oznaka iz `stepStatusLabel` ili prazno); `Uz zahtjev 001 ponesi:` (dvije stavke iz `download`); `Uz obavještenje 002 ponesi:` (7 stavki iz 002 t. 9). Bez ličnih podataka.

---

### Task 1: Provjera okruženja toka

**Files:** – (samo provjera, bez commita osim spajanja `main`)

- [ ] **Step 1: Grana i zavisnost**

```bash
git branch --show-current                         # stream/cedis-pack
git merge-base --is-ancestor faza-a HEAD && echo faza-a-ok
git merge --no-edit main                          # donosi pvgis-assess
grep -c "Nije implementirano\|501" app/Http/Controllers/Api/Assessment/AssessmentPackController.php   # 0
```

Ako `/pack` još vraća 501: `hc send t151 "tok cedis-pack: main nema pvgis-assess"` i stani.

- [ ] **Step 2: Ugovori**

```bash
cat resources/js/fixtures/{pack,pack-record,packs}.json
grep -n "PackResponse\|PackRecord\|PacksResponse\|PackStepKey\|PackStepStatus\|PackStoreRequest\|PackUpdateRequest" resources/js/types/contracts.ts
grep -n -A25 "type PackResponse" resources/js/types/contracts.ts | grep -n "location\|parcel_no\|cadastral_municipality\|kwh_year\|installed_kw"
grep -n "fontkit\|jest-dom" package.json; grep -n "setupFiles" vite.config.ts; cat resources/js/test/setup.ts
grep -n "context\|reset" resources/js/stores/chat.ts
cat routes/api/packs.php app/Http/Controllers/Api/Packs/DocumentPackController.php app/Models/DocumentPack.php
grep -n "documentPacks" app/Models/User.php; grep -n "dokumentacija" routes/web/pages.php
grep -n "function showcase" -A20 database/factories/AssessmentFactory.php | grep -n "pack_eligible"
cat resources/js/pages/pack/index.tsx resources/js/lib/api.ts | head -120
ls resources/js/routes resources/js/actions/App/Http/Controllers/Api/Packs resources/js/components/ui
grep -rn "tok: cedis-pack" tests/
```

Expected: `pack.json` ima ključeve ZIU-3 plana `pvgis-assess`; `pack-record.json`/`packs.json` i tipovi kao u sekciji „Zahtjev za izmjenu ugovora — riješeno", uključujući `PackStepStatus`; `location`, `parcel_no`, `cadastral_municipality`, `kwh_year`, `installed_kw` su `Sourced<… | null>`; `@pdf-lib/fontkit` u `dependencies`, `@testing-library/jest-dom` u `devDependencies`, `setupFiles` pokazuje na `resources/js/test/setup.ts` (jest-dom, `cleanup`, jsdom dodaci); `useChatStore` ima `context: Record<string, unknown>` i `reset()`; tri rute `api.packs.*` sa `auth`; `DocumentPack` kastuje `step_status`/`dates` u `array`; `AssessmentFactory::showcase()` ima `pack_eligible` `true`; stranica dobija prop `assessment: string`; Wayfinder ima `pack`, `api.assessments.pack`, `api.parameters`, `api.packs.{index,store,update}`, `assess.result`, `map`, `login` — zapiši tačne uvoze; `apiPatch` i `ApiError(status, message, errors = {})` postoje; shadcn `button`, `input`, `label`, `checkbox`, `radio-group`, `skeleton`; tri ugovorna testa sa `skip('tok: cedis-pack')` i pripremom iz sekcije „Zahtjev za izmjenu ugovora — riješeno" (`Assessment::factory()->showcase()`), nijedan red u `ContainerTest.php`. Razlika → `hc send t151 "tok cedis-pack: <šta> se razlikuje od plana"` i čekaj.

- [ ] **Step 3: Testovi prolaze** — `php artisan migrate:fresh --seed && php artisan test --compact` (sve PASS ili SKIPPED sa `tok: …`); `npm run types:check && npm run test && npm run build`.

---

### Task 2: `POST /api/packs` i `GET /api/packs`

**Files:**
- Create: `app/Services/Packs/PackStep.php`, `app/Services/Packs/PackRecordPresenter.php`
- Create: `app/Http/Requests/Packs/StorePackRequest.php`
- Modify: `app/Http/Controllers/Api/Packs/DocumentPackController.php` (`index`, `store`)
- Create: `tests/Feature/Packs/Support/PackFixtures.php`
- Test: `tests/Feature/Packs/StorePackTest.php`, `tests/Feature/Packs/ListPacksTest.php`

**Interfaces:**
- Consumes: `DocumentPack`, `Assessment` (`rules_fired.pack_eligible`), `User::documentPacks()`; `expectMatchesContract`; primjeri `pack-record.json`, `packs.json`.
- Produces:
  - `enum PackStep: string` — `SubmitRequest = 'submit_request'`, `TechnicalConditions = 'technical_conditions'`, `BuildingNotice = 'building_notice'`, `Installation = 'installation'`, `CompletionNotice = 'completion_notice'`, `CedisInspection = 'cedis_inspection'`, `SupplyContract = 'supply_contract'` (ovim redom); `static keys(): list<string>`; `static initialStatus(): array<string, 'todo'>`; `static initialDates(): array<string, null>`.
  - `PackRecordPresenter::present(DocumentPack $pack): array{id: int, assessment_id: string, step_status: array<string, string>, dates: array<string, ?string>, created_at: string, updated_at: string}` — svih 7 ključeva redom `PackStep::keys()`; nepoznata ili nedostajuća vrijednost → `'todo'` / `null`; vremena `Y-m-d\TH:i:s\Z` u UTC.
  - `StorePackRequest`: `assessment_id` → `['required', 'uuid']`; u `after()`: nema procjene → greška `Procjena ne postoji.`, `rules_fired.pack_eligible !== true` → `Za ovu procjenu paket dokumenata nije dostupan.`; `attributes()` → `['assessment_id' => 'procjena']`; `assessment(): Assessment`.
  - `DocumentPackController::index(Request $request, PackRecordPresenter $presenter): JsonResponse` → 200 `{packs: [...]}`, samo paketi prijavljenog, `updated_at desc, id desc`.
  - `DocumentPackController::store(StorePackRequest $request, PackRecordPresenter $presenter): JsonResponse` — u transakciji zaključa procjenu (`lockForUpdate`), pa postojeći zapis (isti korisnik + procjena) → 200, inače novi (`forceFill` sa `initialStatus`/`initialDates`) → 201.
  - `PackFixtures::eligibleAssessment(array $rulesFired = []): Assessment` — `Assessment::factory()->showcase()->create()` (oblik `rules_fired` iz plana `pvgis-assess`); kad `$rulesFired` nije prazan, `forceFill(['rules_fired' => array_replace($assessment->rules_fired, $rulesFired)])->save()`; `PackFixtures::pack(User $user, Assessment $assessment, array $attributes = []): DocumentPack`.

- [ ] **Step 1: Napiši testove koji padaju** (`travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'))`)

```php
it('creates a pack record for an eligible assessment', function () {
    $assessment = PackFixtures::eligibleAssessment();
    $response = $this->actingAs(User::factory()->create())
        ->postJson(route('api.packs.store'), ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expectMatchesContract($response, 'pack-record.json');
    expect(array_keys($response->json('step_status')))->toBe(PackStep::keys())
        ->and(array_unique($response->json('step_status')))->toBe(['submit_request' => 'todo'])
        ->and($response->json('dates'))->toBe(PackStep::initialDates())
        ->and($response->json('created_at'))->toBe('2026-12-04T10:00:00Z');
});
```

- `it('returns the same record for the same assessment')` — drugi POST → 200, isti `id`, `DocumentPack::count() === 1`.
- `it('refuses an assessment without a pack')` — `eligibleAssessment(['pack_eligible' => false])` → 422, `errors.assessment_id.0 === 'Za ovu procjenu paket dokumenata nije dostupan.'`, nijedan red.
- `it('refuses unknown and malformed assessment ids')` — `Str::uuid()` → 422 `Procjena ne postoji.`; `'abc'` → 422 na `assessment_id`, nikad 500.
- `it('never stores personal data sent by the browser')` — POST sa `assessment_id` + `'jmb' => '0101990210005', 'last_name' => 'Đurović', 'address' => 'Ulica Slobode 12'` → 201; `json_encode(DB::table('document_packs')->sole())` i `$response->getContent()` ne sadrže `0101990210005`, `Đurović` ni `Ulica Slobode`.
- `it('requires login to create')` — bez prijave → 401.
- `ListPacksTest`: `it('lists only my packs, newest first')` — dva moja paketa (`travelTo` +1 h za drugi), jedan tuđi → 200, `packs` ima 2 zapisa, prvi je noviji; `expectMatchesContract($r, 'packs.json')`. `it('requires login to list')` → 401.

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Packs`
Expected: FAIL (501 iz kontrolera Faze A, klase ne postoje).

- [ ] **Step 3: Implementiraj `PackStep`, `PackRecordPresenter`, `StorePackRequest`, `index` i `store`**

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Packs app/Http/Requests/Packs app/Http/Controllers/Api/Packs tests/Feature/Packs
git commit -m "feat(packs): create and list document pack records without personal data"
```

---

### Task 3: `PATCH /api/packs/{pack}`

**Files:**
- Create: `app/Http/Requests/Packs/UpdatePackRequest.php`
- Modify: `app/Http/Controllers/Api/Packs/DocumentPackController.php` (`update`), `routes/api/packs.php` (`->where('pack', '[0-9]{1,18}')` na `api.packs.update`)
- Test: `tests/Feature/Packs/UpdatePackTest.php`

**Interfaces:**
- Consumes: Task 2 (`PackStep`, `PackRecordPresenter`, `PackFixtures`).
- Produces:
  - `UpdatePackRequest` pravila: `step_status` → `['sometimes', 'array:'.implode(',', PackStep::keys())]`, `step_status.*` → `['in:todo,done']`, `dates` → `['sometimes', 'array:'.implode(',', PackStep::keys())]`, `dates.*` → `['nullable', 'date_format:Y-m-d']`; poruke `step_status.array`/`dates.array` → `Nepoznat korak paketa.`, `step_status.*.in` → `Stanje koraka može biti samo todo ili done.`, `dates.*.date_format` → `Datum mora biti u obliku GGGG-MM-DD.`
  - `DocumentPackController::update(UpdatePackRequest $request, string $pack, PackRecordPresenter $presenter): JsonResponse` — `$request->user()->documentPacks()->findOrFail($pack)`; spaja normalizovano stanje sa poslatim ključevima (`null` u `dates` briše datum); 200.

- [ ] **Step 1: Napiši testove koji padaju**

```php
it('marks a step done with its date and keeps the others', function () {
    $user = User::factory()->create();
    $pack = PackFixtures::pack($user, PackFixtures::eligibleAssessment());

    $response = $this->actingAs($user)->patchJson(route('api.packs.update', $pack->id), [
        'step_status' => ['submit_request' => 'done'],
        'dates' => ['submit_request' => '2026-12-04'],
    ]);

    $response->assertOk();
    expectMatchesContract($response, 'pack-record.json');
    expect($response->json('step_status.submit_request'))->toBe('done')
        ->and($response->json('step_status.technical_conditions'))->toBe('todo')
        ->and($response->json('dates.submit_request'))->toBe('2026-12-04')
        ->and($response->json('dates.installation'))->toBeNull();
});
```

- `it('clears a date with null')` — prvo datum, pa `dates: {submit_request: null}` → `null`, `step_status` netaknut.
- `it('rejects unknown steps, statuses and dates')` — `{step_status: {bribe: 'done'}}`, `{step_status: {submit_request: 'maybe'}}`, `{dates: {submit_request: '4.12.2026.'}}` → svaki 422 sa porukom iz Interfaces; red u bazi nepromijenjen.
- `it('hides packs of other users')` — tuđi paket → 404; `'abc'`, `'-1'`, `'99999999999999999999'` → 404, nikad 500.
- `it('ignores personal fields on update')` — PATCH sa `'jmb' => '0101990210005', 'phone' => '067123456'` → 200; red ne sadrži nijedno.
- `it('requires login to update')` → 401.

- [ ] **Step 2: Pokreni — FAIL** (`php artisan test --compact tests/Feature/Packs/UpdatePackTest.php`; 501)
- [ ] **Step 3: Implementiraj `UpdatePackRequest`, `update` i ograničenje rute**
- [ ] **Step 4: Pokreni — PASS** (`php artisan test --compact tests/Feature/Packs`)
- [ ] **Step 5: Commit** — `vendor/bin/pint --dirty --format agent`; `git add app/Http/Requests/Packs app/Http/Controllers/Api/Packs routes/api/packs.php tests/Feature/Packs`; `git commit -m "feat(packs): update step progress of a document pack"`

---

### Task 4: Podaci paketa — formati, uslovi, popunjavanje, koraci i rokovi

**Files:**
- Create: `resources/js/features/pack/copy.ts` (sve iz **Tekstovi**)
- Create: `resources/js/features/pack/lib/{format,form,eligibility,prefill,steps}.ts`
- Create: `resources/js/features/pack/test/fixtures.ts`
- Test: `resources/js/features/pack/lib/{format,eligibility,prefill,steps}.test.ts` (`footerText` se testira u `format.test.ts`)

**Interfaces:**
- Consumes: `PackResponse`, `PackRecord`, `PackStepKey`, `PackStepStatus`, `Sourced` iz `@/types/contracts` (nullable polja paketa su `Sourced<T | null>`); `formatNumber` iz `@/lib/format`; `@/fixtures/pack.json`.
- Produces:
  - `copy.ts`: sve iz **Tekstovi**; `FORMS_CHECKED_ON: string | null = null` (ISO datum ručnog poređenja, upisuje ga Task 8 Step 5); `footerText(checkedOn: string | null): string` (tekst `footer`, sa ili bez „provjereno").
  - `format.ts`: `formatKw(value: number): string` (`Intl.NumberFormat('sr-Latn-ME', { maximumFractionDigits: 1 })`); `formatDotDate(isoDate: string): string` (`'2026-12-04'` → `'4.12.2026.'`); `todayIso(now: Date): string` (datum u `Europe/Podgorica`, `YYYY-MM-DD`); `monthYearAfter(isoDate: string, months: number): string` (`MONTHS` iz `copy.ts`: `januar` … `decembar`); `formatPlaceName(text: string): string` — ako je tekst sav velikim slovima, svaka riječ dobija veliko prvo slovo (`toLocaleLowerCase('sr-Latn-ME')`), a rimski brojevi (`/^[IVXLC]+$/`) ostaju; inače nepromijenjen (vlastita kopija pravila iz plana `map`, bez uvoza iz `features/map`).
  - `form.ts`: `type Address = { street: string; houseNo: string; postalCode: string; place: string }`; `type PackFormState = { technical: { objectType, parcelNo, cadastralMunicipality, plantName, plantPurpose, generatorCount, sngKva, pngKw, ungKv, ingA, cosPhi, frequencyHz, certificate, contractorName, conditionsNo, conditionsDate: string; converterControl: 'grid' | 'own' | '' }; personal: { lastName, fatherName, firstName, jmb, phone, email: string; residence: Address; objectAddress: Address }; connection: { meterNo, billingPointNo, plannedConnection, place, date: string }; saveDraft: boolean }`; `emptyAddress(): Address`.
  - `eligibility.ts`: `packChecks(pack: PackResponse, simplifiedMaxKw: number | null): { label: string; ok: boolean }[]` (4 provjere iz `conditions`, redom); `packBlockReason(pack: PackResponse, simplifiedMaxKw: number | null): string | null` — `null` ako i samo ako je `pack.eligible`; inače prvi od `noPower` (`installed_kw.value === null`), `outside`, `apartment`, `overConnection`, `overSimplified` (`regime !== 'net_metering'`), `generic`; `monophaseWarning(pack: PackResponse): string | null` (`phases === 1`).
  - `prefill.ts`: `chatMeterNumber(context: Record<string, unknown>): string | null` — `context.meterNumber` kad je string sa bar jednim znakom poslije `trim()` (vraća `trim`-ovan), inače `null` (`''` = preskočeno, `null`/nema ključa = nije pitano, drugi tip = `null`); `prefillForm(pack: PackResponse, today: string, meterNumber: string | null): PackFormState` — `objectType`: `house` → `porodična stambena kuća`, ostalo `''`; `parcelNo` iz `pack.parcel_no`; `cadastralMunicipality`, `objectAddress.place`, `connection.place` iz `pack` kroz `formatPlaceName` (`null` → `''`); `connection.meterNo` = `meterNumber ?? ''`; `plantName` `Fotonaponska elektrana {3,9} kW` (`installed_kw.value === null` → `Fotonaponska elektrana`); `plantPurpose` `proizvodnja električne energije za sopstvenu potrošnju (kupac-proizvođač)`; `plannedConnection` = `monthYearAfter(today, 2)`; `connection.date` = `formatDotDate(today)`; `saveDraft: true`; ostalo `''`.
  - `steps.ts`: `PACK_STEPS: readonly PackStepKey[]` (red kao u `PackStepKey`); `type PackProgress = Pick<PackRecord, 'step_status' | 'dates'>`; `emptyProgress(): PackProgress`; `nextStep(p: PackProgress): PackStepKey | null` (prvi `todo`); `stepDeadline(p: PackProgress, decisionDays: number | null): string | null` (`dates.submit_request + decisionDays` dana, `YYYY-MM-DD`, preko `date-fns` `addDays`/`parseISO`/`format`); `stepStatusLabel(key: PackStepKey, p: PackProgress, decisionDays: number | null): string | null` (`done` → `predato:`/`urađeno: {datum}`; sljedeći korak → `rok: {datum}` kad postoji rok, inače `sljedeći korak`; ostali `null`).
  - `test/fixtures.ts`: `type DeepPartial<T> = T extends readonly unknown[] ? T : T extends object ? { [K in keyof T]?: DeepPartial<T[K]> } : T` (definiše se ovdje, ne uvozi iz drugog toka); `packFixture(overrides?: DeepPartial<PackResponse>): PackResponse` — `structuredClone` od `@/fixtures/pack.json` (`as PackResponse`, jer JSON uvoz širi literale) duboko spojen sa `overrides` (objekti rekurzivno, nizovi i `null` se zamjenjuju); `filledForm(): PackFormState` — `prefillForm(packFixture(), '2026-12-04', null)` + `lastName 'Đurović'`, `fatherName 'Šćepan'`, `firstName 'Čedo'`, `jmb '0101990210005'`, `residence {Ulica Slobode, 12, 81000, Podgorica}`, `objectAddress {Aerodromska, 22, 81000, Podgorica}`, `phone '067 123 456'`, `email 'ime@primjer.me'`, `meterNo '12345678'`, `billingPointNo '700123'`.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
it('formats like the design', () => {
  expect(formatKw(3.9)).toBe('3,9'); expect(formatKw(11)).toBe('11');
  expect(formatDotDate('2026-12-04')).toBe('4.12.2026.');
  expect(todayIso(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
  expect(monthYearAfter('2026-12-04', 2)).toBe('februar 2027.');
  expect(monthYearAfter('2026-11-30', 2)).toBe('januar 2027.');
  expect(monthYearAfter('2026-03-31', 2)).toBe('maj 2026.');
  expect(formatPlaceName('PODGORICA III')).toBe('Podgorica III');
  expect(formatPlaceName('HERCEG NOVI')).toBe('Herceg Novi');
  expect(formatPlaceName('ŽABLJAK')).toBe('Žabljak');
  expect(formatPlaceName('Podgorica III')).toBe('Podgorica III');
});

it('shows the check date only after the manual comparison', () => {
  expect(footerText(null)).toBe('Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); nije pravni savjet.');
  expect(footerText('2026-12-04')).toBe('Pripremljeno po obrascu 153-DEV v1 (25.09.2025.); provjereno 4.12.2026.; nije pravni savjet.');
});

it('computes the CEDIS deadline from the submission date', () => {
  const p = emptyProgress();
  p.step_status.submit_request = 'done'; p.dates.submit_request = '2026-12-04';
  expect(nextStep(p)).toBe('technical_conditions');
  expect(stepDeadline(p, 30)).toBe('2027-01-03');
  expect(stepStatusLabel('submit_request', p, 30)).toBe('predato: 4.12.2026.');
  expect(stepStatusLabel('technical_conditions', p, 30)).toBe('rok: 3.1.2027.');
  expect(stepStatusLabel('technical_conditions', p, null)).toBe('sljedeći korak');
  expect(stepStatusLabel('installation', p, 30)).toBeNull();
});
```

- `eligibility.test.ts`: showcase → `packBlockReason(...) === null`, 4 provjere `ok`, druga je `Snaga 3,9 kW je do 16 kW: pojednostavljeni postupak` (sa 16) i `…u granici pojednostavljenog postupka` (sa `null`); `eligible: false` + `building_type: 'apartment_building'` → tekst `apartment`; `installed_kw 12`, `connection_kw 11` → `Snaga 12 kW prelazi priključnu snagu 11 kW (Zakon o OIE čl. 62 st. 1). Smanji snagu u procjeni.`; `regime: 'net_billing'`, 20 kW → `overSimplified` sa ` od 16 kW`; `in_montenegro: false` → `outside`; `installed_kw.value: null` → `noPower`; `phases: 1` → `monophaseWarning` nije `null`.
- `prefill.test.ts`: `prefillForm(packFixture(), '2026-12-04', null)` → `objectType 'porodična stambena kuća'`, `parcelNo '2090/144'`, `cadastralMunicipality 'Podgorica III'`, `objectAddress.place 'Podgorica'`, `plantName 'Fotonaponska elektrana 3,9 kW'`, `plannedConnection 'februar 2027.'`, `connection.date '4.12.2026.'`, `connection.meterNo ''`, `personal.jmb ''`, `saveDraft true`; `location`/`parcel_no` `{ value: null, src: 'user' }` → `''` (nikad `'null'`); `cadastral_municipality: { value: 'PODGORICA III', src: 'emapa' }`, `location: { value: 'PODGORICA', src: 'emapa' }` → `'Podgorica III'`, `objectAddress.place 'Podgorica'`.
- `it('prefills the meter number from the chat')` — `prefillForm(packFixture(), '2026-12-04', '12345678').connection.meterNo === '12345678'`; `chatMeterNumber({ meterNumber: ' 87654321 ' }) === '87654321'`; `chatMeterNumber({ meterNumber: '' })`, `chatMeterNumber({ meterNumber: null })`, `chatMeterNumber({})`, `chatMeterNumber({ meterNumber: 42 })` → `null`.

- [ ] **Step 2: Pokreni — FAIL** (`npm run test -- resources/js/features/pack/lib`)
- [ ] **Step 3: Implementiraj `copy.ts` i module iz Interfaces**
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check`
- [ ] **Step 5: Commit** — `git add resources/js/features/pack && git commit -m "feat(pack): conditions, prefill, steps and deadlines"`

---

### Task 5: Lični podaci u pregledaču — JMB, provjera forme, nacrt i napredak gosta

**Files:**
- Create: `resources/js/features/pack/lib/{jmb,validate,draft-storage,progress-storage}.ts`
- Test: `resources/js/features/pack/lib/{jmb,validate,draft-storage,progress-storage}.test.ts`

**Interfaces:**
- Consumes: Task 4 (`PackFormState`, `PackProgress`, `emptyProgress`, `copy`).
- Produces:
  - `isValidJmb(value: string): boolean` — 13 cifara; `s = 7(a1+a7)+6(a2+a8)+5(a3+a9)+4(a4+a10)+3(a5+a11)+2(a6+a12)`, `m = 11 − (s mod 11)`, `m > 9` → `0`; ispravan kad je `m === a13`.
  - `validatePersonal(form: PackFormState): Partial<Record<'jmb' | 'residencePostalCode' | 'objectPostalCode' | 'email', string>>` — prazna polja su dozvoljena; popunjen JMB mora proći `isValidJmb`, poštanski broj `^\d{5}$`, e-mail `^[^\s@]+@[^\s@]+\.[^\s@]+$`; poruke iz `copy.personal`.
  - `saveDraft(assessmentId: string, form: PackFormState): boolean`, `loadDraft(assessmentId: string): PackFormState | null`, `clearDraft(assessmentId: string): void` — ključ `voltis-pack-draft:<id>`; upisuje kopiju sa `personal.jmb = ''`; svaki pristup `localStorage` u `try/catch` (greška → `false`/`null`, bez izuzetka); `loadDraft` vraća `null` za neispravan JSON.
  - `saveGuestProgress(assessmentId: string, p: PackProgress): boolean`, `loadGuestProgress(assessmentId: string): PackProgress` — ključ `voltis-pack-progress:<id>`; nepoznati ključevi se odbacuju, nedostajući su `todo`/`null`.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
it('checks the JMB control digit', () => {
  expect(isValidJmb('0101990210005')).toBe(true);
  expect(isValidJmb('0101990210006')).toBe(false);
  expect(isValidJmb('010199021000')).toBe(false);
  expect(isValidJmb('01019902100a5')).toBe(false);
});

it('never writes the JMB into the draft', () => {
  const form = filledForm();
  expect(saveDraft('a1', form)).toBe(true);
  const raw = localStorage.getItem('voltis-pack-draft:a1')!;
  expect(raw).not.toContain('0101990210005');
  expect(raw).toContain('Đurović');
  expect(loadDraft('a1')?.personal.jmb).toBe('');
  expect(form.personal.jmb).toBe('0101990210005'); // original nije diran
});
```

- `it('survives a broken or blocked storage')` — `vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('QuotaExceededError') })` → `saveDraft` vraća `false`; `localStorage.setItem('voltis-pack-draft:a1', '{')` → `loadDraft('a1') === null`.
- `it('clears the draft')` — poslije `clearDraft('a1')` ključ ne postoji.
- `validate.test.ts`: prazna forma → `{}`; JMB `0101990210006` → `{ jmb: 'JMB nije ispravan: provjeri cifre.' }`; poštanski `8100` → `Poštanski broj ima 5 cifara.`; e-mail `ime@` → `E-mail adresa nije ispravna.`
- `progress-storage.test.ts`: upis/čitanje vraća isto; `{step_status: {bribe: 'done'}}` u storage-u → `loadGuestProgress` = `emptyProgress()`.

- [ ] **Step 2: Pokreni — FAIL** (`npm run test -- resources/js/features/pack/lib`)
- [ ] **Step 3: Implementiraj**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add resources/js/features/pack/lib && git commit -m "feat(pack): JMB check, form validation and local draft without JMB"`

---

### Task 6: PDF temelj — font, prelamanje, tok strane, crtanje

**Files:**
- Create: `resources/js/features/pack/fonts/{IBMPlexSans-Regular.ttf,IBMPlexSans-SemiBold.ttf,OFL.txt}`
- Create: `resources/js/features/pack/pdf/{types,text,flow,render,fonts}.ts`
- Create: `resources/js/features/pack/test/fonts.ts` (`testFonts(): PackFonts` — `readFileSync` iz `features/pack/fonts/`)
- Test: `resources/js/features/pack/pdf/{text,flow,render}.test.ts`

**Interfaces:**
- Consumes: `pdf-lib`, `@pdf-lib/fontkit`; `footerText(FORMS_CHECKED_ON)` iz `copy.ts`.
- Produces:
  - `types.ts`: `type Weight = 'regular' | 'bold'`; `type Measure = (text: string, size: number, weight: Weight) => number`; `type PdfOp = { kind: 'text'; page: number; x: number; y: number; text: string; size: number; weight: Weight; chrome?: true } | { kind: 'line'; page: number; x1: number; y1: number; x2: number; y2: number; thickness: number } | { kind: 'rect'; page: number; x: number; y: number; width: number; height: number; thickness: number } | { kind: 'mark'; page: number; x: number; y: number; size: number; checked: boolean }` (`chrome` = zaglavlje i podnožje); `type PdfDoc = { title: string; pageCount: number; ops: PdfOp[] }`; `type PackFonts = { regular: Uint8Array; bold: Uint8Array }`; `PAGE = { width: 595.28, height: 841.89, marginX: 56, marginTop: 48, marginBottom: 64 }`; veličine slova 10 (tekst), 8 (napomene), 11 (naslovi sekcija), 7,5 (podnožje).
  - `text.ts`: `fitText(text: string, maxWidth: number, size: number, weight: Weight, measure: Measure): string[]` — prelom na razmacima; riječ šira od reda se lomi po znakovima; `''` → `['']`.
  - `flow.ts`: `class FlowWriter` — `constructor(o: { title: string; measure: Measure; header: { kind: 'form'; left: string; heading: string; code: string } | { kind: 'plain'; badge?: string } })`; metode (vraćaju `this`): `gap(points)`, `text(text, o?: { size?; weight?; align?: 'left' | 'center' | 'right'; indent?; underline? })`, `field(label, value, o?: { unit?; indent?; bullet? })` (prazna vrijednost → samo linija do kraja reda, bez `text` op-a), `inline(fields: { label: string; value: string; width: number }[])`, `choices(options: { label: string; checked: boolean }[], o?: { indent?; inline? })`, `table(rows: string[][], colWidths: number[], o?: { boldFirstColumn?; boldFirstRow?; merge?: { row: number; rows: number }[] })` (ćelija se prelama, visina reda = najviša ćelija, prelom strane samo između redova), `signatures(captions: string[])`; `finish(): PdfDoc`. Prije svakog bloka: nema mjesta do `marginBottom` → nova strana. `finish()` crta zaglavlje na svakoj strani (`form`: tri ćelije — lijevo podebljano `left`, sredina podebljano `heading`, desno `Oznaka: {code}` / `Verzija: 1` / `Strana n od N`; `plain`: samo `badge` gore desno) i podnožje `footerText(FORMS_CHECKED_ON)` (+ `Strana n od N` desno za `plain`).
  - `fonts.ts`: `loadPackFonts(): Promise<PackFonts>` (`?url` uvoz oba TTF-a, `fetch`, keš u modulu); `createMeasure(fonts: PackFonts): Measure` (`fontkit.create(bytes)`, `layout(text).advanceWidth / unitsPerEm * size`).
  - `render.ts`: `renderPdf(doc: PdfDoc, fonts: PackFonts, createdOn: string): Promise<Uint8Array>` (`buildPack` šalje `d.today`) — `registerFontkit`, `embedFont(bytes, { subset: true })`, boja `rgb(0,0,0)`; `mark` = kvadrat, a za `checked` dvije dijagonale; metapodaci: `setTitle(doc.title)`, `setCreator('Voltis')`, `setProducer('Voltis (pdf-lib)')`, `setLanguage('sr-Latn-ME')`, `setCreationDate`/`setModificationDate(new Date(createdOn))`, bez autora i teme.

- [ ] **Step 1: Preuzmi font (jednom, u repo)** — zvanični IBM paket `@ibm/plex-sans` se samo raspakuje (`npm pack`), ne instalira; `package.json` se ne mijenja. Jednokratan mrežni korak, nije dio testova.

```bash
D=resources/js/features/pack/fonts && mkdir -p $D
T=$(mktemp -d) && (cd $T && npm pack @ibm/plex-sans --silent && tar xzf ./*.tgz)
for w in Regular SemiBold; do cp "$(find $T/package -path '*ttf*' -name "IBMPlexSans-$w.ttf" | head -1)" $D/; done
cp "$(find $T/package -maxdepth 2 -iname 'LICENSE*' | head -1)" $D/OFL.txt
file $D/*.ttf; grep -c "SIL OPEN FONT LICENSE" $D/OFL.txt
```

Expected: oba fajla `TrueType Font data`; `OFL.txt` sadrži `SIL OPEN FONT LICENSE` (≥ 1). Veličina u bajtovima se ne provjerava — pokrivenost slova provjerava `render.test.ts`. Ako `npm pack` ne uspije ili u paketu nema TTF-a: isti fajlovi iz `https://github.com/IBM/plex` (`packages/plex-sans/fonts/complete/ttf/`) i njegov `LICENSE.txt`; ništa drugo ne mijenjaj.

- [ ] **Step 2: Napiši testove koji padaju** (lažno mjerenje `const measure: Measure = (t, size) => t.length * size * 0.5`)

```ts
it('wraps text inside the given width', () => {
  expect(fitText('Ulica Slobode 12', 400, 10, 'regular', measure)).toEqual(['Ulica Slobode 12']);
  const lines = fitText('Bulevar '.repeat(30).trim(), 200, 10, 'regular', measure);
  expect(lines.length).toBeGreaterThan(1);
  lines.forEach((l) => expect(measure(l, 10, 'regular')).toBeLessThanOrEqual(200));
  expect(fitText('x'.repeat(100), 100, 10, 'regular', measure).join('')).toBe('x'.repeat(100));
});

it('breaks pages and numbers them in the form header', () => {
  const w = new FlowWriter({ title: 'T', measure, header: { kind: 'form', left: 'CEDIS', heading: 'Naslov', code: '153-DEV-001' } });
  for (let i = 0; i < 80; i++) w.field(`Polje ${i}:`, i % 2 ? `vrijednost ${i}` : '');
  const doc = w.finish();
  const texts = doc.ops.filter((o) => o.kind === 'text');
  expect(doc.pageCount).toBeGreaterThanOrEqual(2);
  expect(texts.map((t) => t.text)).toContain(`Strana 2 od ${doc.pageCount}`);
  texts.forEach((t) => {
    expect(t.y).toBeGreaterThanOrEqual(30);
    expect(t.x + measure(t.text, t.size, t.weight)).toBeLessThanOrEqual(PAGE.width - PAGE.marginX + 0.01);
  });
  expect(texts.filter((t) => t.text.startsWith('Pripremljeno po obrascu 153-DEV v1')).length).toBe(doc.pageCount);
  expect(texts.some((t) => t.text === 'vrijednost 0')).toBe(false);
});
```

- `flow.test.ts`: `field('Broj:', '')` daje `line` op i nijedan `text` op za vrijednost; `table` sa ćelijom od 200 znakova daje više `text` op-ova u toj ćeliji, svi unutar širine kolone; `choices` daje `mark` op-ove redom sa `checked` kao na ulazu.
- `render.test.ts`: `it('embeds a font with Montenegrin letters')` — dokument od 2 strane sa `Đurović Šćepan Čedo, „navodnici", cos φ, ≤ 16 kW`, `rect`, `line`, `mark` → `renderPdf(doc, testFonts(), '2026-12-04')` ne baca; bajtovi počinju sa `%PDF-`; `PDFDocument.load` → `getPageCount() === 2`, `getTitle() === doc.title`, `getAuthor()` `undefined`; dužina < 400.000 bajtova (podskup fonta). `createMeasure(testFonts())('Đ', 10, 'regular') > 0` i šire za duži tekst. `it('covers every letter the forms use')` — za `regular` i `bold`: `fontkit.create(bytes).hasGlyphForCodePoint(cp)` je `true` za svaki znak iz `čćđšžČĆĐŠŽφ„“”–·≤°`.

- [ ] **Step 3: Pokreni — FAIL** (`npm run test -- resources/js/features/pack/pdf`)
- [ ] **Step 4: Implementiraj `types`, `text`, `flow`, `fonts`, `render`**
- [ ] **Step 5: Pokreni — PASS**; `npm run types:check` (ako `?url` uvoz `.ttf` nema tip, `/// <reference types="vite/client" />` u `fonts.ts`)
- [ ] **Step 6: Commit** — `git add resources/js/features/pack/{fonts,pdf,test} && git commit -m "feat(pack): PDF layout engine and renderer with embedded IBM Plex Sans"`

---

### Task 7: Obrazac 153-DEV-001

**Files:**
- Create: `resources/js/features/pack/pdf/document-data.ts`, `resources/js/features/pack/pdf/forms/form-001.ts`
- Create: `resources/js/features/pack/test/pdf.ts` (`bodyText(doc): string` — tekst svih ne-`chrome` op-ova spojen razmakom; `expectInOrder(haystack: string, needles: string[])`; `marks(doc): boolean[]`)
- Test: `resources/js/features/pack/pdf/forms/form-001.test.ts`, `resources/js/features/pack/pdf/document-data.test.ts`

**Interfaces:**
- Consumes: Task 4 (`PackFormState`, `PackProgress`, `formatKw`, `formatDotDate`), Task 6 (`FlowWriter`, `Measure`, `PdfDoc`); `formatNumber`.
- Produces:
  - `type PackDocumentData = { today: string; installedKw: string; kwhYear: string; kwhMonth: string[]; location: string; decisionDays: number | null; progress: PackProgress; form: PackFormState }` — `today` ISO; brojevi već formatirani; nepoznato = `''` (12 × `''` za mjesece).
  - `toDocumentData(pack: PackResponse, form: PackFormState, progress: PackProgress, today: string): PackDocumentData` — `location` = `formatPlaceName(pack.location.value ?? '')`; `decisionDays` = `pack.cedis_decision_days.value`.
  - `fullName(p: PackFormState['personal'], order: 'last_first' | 'first_last'): string` (`'Đurović Šćepan Čedo'` / `'Čedo Šćepan Đurović'`, bez dvostrukih razmaka); `addressLine(a: Address): string` (`'Ulica Slobode 12, 81000 Podgorica'`; prazni dijelovi i zarezi otpadaju); `objectAddressLine(d: PackDocumentData): string` (adresa + ` (parcela {p}, K.O. {ko})` kad su poznati).
  - `layoutForm001(d: PackDocumentData, measure: Measure): PdfDoc` — naslov `Zahtjev 153-DEV-001`; raspored iz **Obrasci → 153-DEV-001**.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const data = toDocumentData(packFixture(), filledForm(), emptyProgress(), '2026-12-04');

it('follows the field order of the original 153-DEV-001', () => {
  const doc = layoutForm001(data, measure);
  expectInOrder(bodyText(doc), [
    'Broj:', 'Od:', 'godine', 'Na osnovu člana 62 Zakona o korišćenju energije iz obnovljivih izvora',
    'Zahtjev za priključenje elektrane na distributivni sistem', 'Podaci o elektrani:', 'Osnovni podaci',
    'Tip objekta: porodična stambena kuća', 'Lokacija objekta (mjesto): Podgorica',
    'Korišćena primarna energija (voda, vjetar, sunce, biomasa, otpad itd.): sunce',
    'Instalisana snaga elektrane: 3,9 kW',
    'Broj brojila preko koga se vrši razmjena električne energije: 12345678',
    'Godišnja proizvodnja elektrane: 4.994 kWh', 'Procijenjena godišnja proizvodnja po mjesecima',
    '1 2 3 4 5 6', '246 273 409 468 533 569', '7 8 9 10 11 12', '620 578 460 374 244 219',
    'Planirano vrijeme priključenja na mrežu: februar 2027.',
    'Podaci o generatorima (za više različitih generatora – poseban prilog)',
    'a) sinhroni', 'g) fotogeni sa invertorom', 'Podaci o generatoru', 'Prividna snaga Sng (kVA) --- --- --- ---',
    'Faktor snage cos φ', 'MEST EN 50549-1', 'Samo za elektranu na vjetar', 'Samo za pretvarače',
    'a) vođeno preko mreže', 'b) sopstveno vođenje', 'Priključenje na elektrodistributivni sistem:',
    'paralelan rad sa mrežom Operatora distributivnog sistema', 'Naponski nivo priključka na mrežu 0,4 kV',
    'Priložena dokumentacija:', 'Ovjerena jednopolna šema priključenja elektrane,', 'Originalan List nepokretnosti.',
    'Podaci o podnosiocu zahtjeva za fizička lica:', 'Prezime, ime oca i ime Đurović Šćepan Čedo',
    'Jedinstveni matični broj 0101990210005', 'Adresa stanovanja Ulica Slobode 12, 81000 Podgorica',
    'Adresa objekta koji se priključuje Aerodromska 22, 81000 Podgorica (parcela 2090/144, K.O. Podgorica III)',
    'Kontakt telefon 067 123 456', 'Podaci o podnosiocu zahtjeva za pravna lica:', 'PIB', 'Registracioni broj',
    'U Podgorica', 'dana 4.12.2026. godine',
  ]);
  // vrsta generatora (g), upravljanje (prazno), način rada (paralelan)
  expect(marks(doc)).toEqual([false, false, false, true, false, false, true, false]);
  expect(doc.ops.some((o) => o.kind === 'text' && o.chrome && o.text === 'Oznaka: 153-DEV-001')).toBe(true);
});
```

- `it('leaves unknown values as blank lines')` — `toDocumentData(packFixture({ location: { value: null, src: 'user' }, parcel_no: { value: null, src: 'user' }, cadastral_municipality: { value: null, src: 'user' } }), prefillForm(..., '2026-12-04', null), ...)` → `bodyText` ne sadrži `null`, `undefined`, `NaN` ni ` 0 `; sadrži `Lokacija objekta (mjesto):` i `Prezime, ime oca i ime`; broj `line` op-ova veći nego za popunjenu formu.
- `it('fills the first generator column and the converter control')` — `technical.sngKva '4,0'`, `converterControl 'grid'` → `Prividna snaga Sng (kVA) 4,0 --- --- ---`; `marks` = `[false, false, false, true, true, false, true, false]`.
- `it('keeps a very long address inside the page')` — `residence.street = 'Bulevar '.repeat(20)` → svi `text` op-ovi unutar margina (kao u Task 6), adresa je u bar dva reda, cijela adresa postoji u `bodyText`.
- `it('is deterministic')` — dva poziva daju `toEqual` iste `PdfDoc`.
- `document-data.test.ts`: `kwhMonth` = `['246', …, '219']`, `installedKw '3,9'`, `kwhYear '4.994'`; `kwh_year.value: null` → `kwhYear ''` i 12 × `''`; `fullName`/`addressLine` primjeri iz Interfaces; `addressLine(emptyAddress()) === ''`.

- [ ] **Step 2: Pokreni — FAIL** (`npm run test -- resources/js/features/pack/pdf`)
- [ ] **Step 3: Implementiraj `document-data.ts` i `layoutForm001`**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Ručno uporedi sa originalom** — privremeni test (ne commituje se) koji `renderPdf`-om upiše PDF u `/tmp/voltis-001.pdf`; otvori ga pored str. 10–11 originala (SPEC §21 link): isti redosljed blokova, tabele mjeseci i generatora, kućice. Razlika → popravi raspored. `FORMS_CHECKED_ON` se još ne mijenja (upisuje se u Task 8 Step 5, kad su upoređena sva tri obrasca).
- [ ] **Step 6: Commit** — `git add resources/js/features/pack && git commit -m "feat(pack): CEDIS form 153-DEV-001 layout"`

---

### Task 8: Obrazac 153-DEV-002 i Prilog 1

**Files:**
- Create: `resources/js/features/pack/pdf/forms/{form-002,annex-1}.ts`
- Test: `resources/js/features/pack/pdf/forms/{form-002,annex-1}.test.ts`

**Interfaces:**
- Consumes: Task 7 (`PackDocumentData`, `fullName`, `bodyText`, `expectInOrder`, `marks`), Task 6.
- Produces: `layoutForm002(d: PackDocumentData, measure: Measure): PdfDoc` (naslov `Obavještenje 153-DEV-002`); `layoutAnnex1(d: PackDocumentData, measure: Measure): PdfDoc` (naslov `Prilog 1 – izjava izvođača`). Raspored iz **Obrasci**.

- [ ] **Step 1: Napiši testove koji padaju**
  - `form-002`: `expectInOrder(bodyText(doc), ['dostavljam', 'Obavještenje o ispunjenosti tehničkih uslova broj', 'i o izgradnji elektrane', 'I. PODACI O LICU KOJE DOSTAVLJA OBAVJEŠTENJE:', '( popuniti za fizičko lice )', 'Ime , Ime oca i prezime Čedo Šćepan Đurović', 'JMB: 0101990210005', 'Mjesto: Podgorica', 'Poštanski broj: 81000', 'Ulica: Ulica Slobode', 'Broj: 12', 'E-mail: ime@primjer.me', 'Telefon: 067 123 456', '( popuniti za pravno lice )', 'zastupan po PUNOMOĆNIKU', 'II. PODACI O OBJEKTU', 'Lokacija objekta (mjesto): Podgorica', 'parcela br. 2090/144', 'K.O. Podgorica III', 'sunce', 'Instalisana snaga elektrane', 'kVA', 'Naponski nivo priključka 0,4 kV', 'Ulica: Aerodromska', 'Broj: 22', 'III. BROJ OBRAČUNSKIH MJERNIH MJESTA', 'Obračunsko 700123', '(upisati broj obračunskog mjernog mjesta)', 'Mjesto: Podgorica', 'Datum: 4.12.2026.', 'Podnosilac zahtjeva', '/potpis**', '** Svojim potpisom potvrđujem tačnost i potpunost podataka navedenih u ovom Zahtjevu', 'OBAVEZNI PRILOZI:', 'izvod iz registra sa PIB-om i žiro računom za pravna lica;', 'ateste proizvođača opreme;'])`; `marks(doc)` = `[true, false, false, false, false, false, false, false, false]` (Obračunsko, Broj, 7 priloga); bez `billingPointNo` prva je `false`.
  - `it('never turns kW into kVA')` — `sngKva ''` → `bodyText` ne sadrži `3,9 kVA`; `sngKva '4,0'` → sadrži `Instalisana snaga elektrane 4,0 kVA`.
  - `it('prints the technical conditions number when known')` — `conditionsNo '10-10-123'`, `conditionsDate '15.1.2027.'` → `broj 10-10-123 od 15.1.2027.`
  - `annex-1`: `expectInOrder(bodyText(doc), ['Prilog 1:', '(naziv privrednog društva, pravnog lica odnosno preduzetnika)', 'I Z J A V L J U J E M', 'DA JE OBJEKAT - ELEKTRANA', 'Naziv: Fotonaponska elektrana 3,9 kW', 'Lokacija (mjesto): Podgorica', 'Katastarska opština i parcela: Podgorica III, 2090/144', 'Tip objekta: porodična stambena kuća', 'Namjena objekta: proizvodnja električne energije za sopstvenu potrošnju (kupac-proizvođač)', 'Korišćena primarna energija: sunce', 'I. izgrađen u skladu sa:', 'izdatim od strane CEDIS-a broj:', 'DA NEMA SKRIVENIH MANA I DA JE PODOBAN ZA UPOTREBU', 'Pod krivičnom i materijalnom odgovornošću', '(mjesto i datum)', '(potpis ovlašćenog lica)'])`; `contractorName 'Sunce Gradnja d.o.o.'` → `bodyText` sadrži `Prilog 1: Sunce Gradnja d.o.o. (naziv privrednog društva`; Prilog 1 ne sadrži JMB ni ime podnosioca.
  - Oba: prazna forma → nema `null`/`undefined`/`NaN`.
- [ ] **Step 2: Pokreni — FAIL** (`npm run test -- resources/js/features/pack/pdf/forms`)
- [ ] **Step 3: Implementiraj `layoutForm002` i `layoutAnnex1`**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Ručno poređenje i datum provjere** — kao Task 7 Step 5, sa str. 12–14 originala (002 i Prilog 1); ponovo i 001 ako je raspored mijenjan. Tek kad su sva tri obrasca bez razlike: u `copy.ts` postavi `FORMS_CHECKED_ON` na današnji datum (`YYYY-MM-DD`, dan poređenja) i pokreni `npm run test -- resources/js/features/pack` → PASS.
- [ ] **Step 6: Commit** — `git add resources/js/features/pack && git commit -m "feat(pack): CEDIS form 153-DEV-002 and contractor statement layouts"`

---

### Task 9: Dopis za opštinu, list koraka i ZIP

**Files:**
- Create: `resources/js/features/pack/pdf/forms/{municipal-letter,steps-sheet}.ts`, `resources/js/features/pack/pdf/build-pack.ts`
- Test: `resources/js/features/pack/pdf/forms/{municipal-letter,steps-sheet}.test.ts`, `resources/js/features/pack/pdf/build-pack.test.ts`

**Interfaces:**
- Consumes: Task 4 (`PACK_STEPS`, `stepStatusLabel`, `copy.steps`, `copy.download`), Task 6 (`renderPdf`, `createMeasure`), Task 7–8 (layout funkcije); `jszip`.
- Produces:
  - `layoutMunicipalLetter(d: PackDocumentData, measure: Measure): PdfDoc` (naslov `Prijava građenja – nacrt dopisa`); `layoutStepsSheet(d: PackDocumentData, measure: Measure): PdfDoc` (naslov `Koraci i rokovi priključenja`).
  - `PACK_FILES = ['153-DEV-001-zahtjev.pdf', '153-DEV-002-obavjestenje.pdf', '153-DEV-prilog-1-izjava-izvodjaca.pdf', 'prijava-gradjenja-dopis-nacrt.pdf', 'koraci-i-rokovi.pdf'] as const`; `type PackFileName = (typeof PACK_FILES)[number]`.
  - `buildPack(d: PackDocumentData, fonts: PackFonts, onFileReady?: (name: PackFileName) => void): Promise<{ files: { name: PackFileName; bytes: Uint8Array }[]; zip: Uint8Array }>` — redom `PACK_FILES`, `onFileReady` poslije svakog; ZIP `generateAsync({ type: 'uint8array', compression: 'DEFLATE' })`.
  - `packZipName(today: string): string` → `voltis-cedis-paket-2026-12-04.zip`; `downloadBytes(bytes: Uint8Array, name: string, type: 'application/pdf' | 'application/zip'): void` (object URL, `<a download>`, `revokeObjectURL` poslije klika).

- [ ] **Step 1: Napiši testove koji padaju**
  - `municipal-letter`: postoji `chrome` op `NACRT` (zaglavlje `plain` sa `badge: 'NACRT'`); `bodyText` sadrži redom `Komunalna inspekcija, Opština Podgorica`, `Predmet: Prijava građenja fotonaponskog sistema na postojećem objektu`, `člana 74a Zakona o izgradnji objekata`, `Instalisana snaga sistema 3,9 kW`, `1. Elaborat statičke stabilnosti objekta (licencirani inženjer)`, `2. Dokaz o uslovima priključenja`, `Napomena: opštinski obrazac prijave građenja nije pronađen`; bez lokacije → `Komunalna inspekcija, Opština` + linija, bez `null`.
  - `steps-sheet`: progress sa predatim korakom 1 (`2026-12-04`) → `expectInOrder` sa `1 Predaja zahtjeva 001 na arhivi CEDIS-a Dopuna u roku od 3 dana ako nešto fali. predato: 4.12.2026.`, `2 CEDIS izdaje tehničke uslove ili odbija Najkasnije 30 dana. rok: 3.1.2027.`, `4 Ugradnja (izvođač) Specifikacija iz procjene: 3,9 kWp.`, `Uz zahtjev 001 ponesi:`, `Uz obavještenje 002 ponesi:`; `bodyText` ne sadrži `Đurović` ni `0101990210005`.
  - `build-pack`: `it('zips five PDFs in order')` — `buildPack(data, testFonts(), spy)`; `spy` pozvan 5 puta redom `PACK_FILES`; `JSZip.loadAsync(zip)` ima tačno `PACK_FILES`; svaki fajl počinje sa `%PDF-` i `PDFDocument.load` ga otvara; `packZipName('2026-12-04') === 'voltis-cedis-paket-2026-12-04.zip'`.
- [ ] **Step 2: Pokreni — FAIL** (`npm run test -- resources/js/features/pack/pdf`)
- [ ] **Step 3: Implementiraj**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add resources/js/features/pack/pdf && git commit -m "feat(pack): municipal letter draft, steps sheet and ZIP builder"`

---

### Task 10: Stranica — podaci, zaglavlje, korak „Uslovi", bočne kartice, stanja bez paketa

**Files:**
- Create: `resources/js/features/pack/hooks/use-pack-data.ts`
- Create: `resources/js/features/pack/components/{pack-header,pack-stepper,privacy-notice,prefilled-card,steps-card,conditions-step,pack-unavailable,pack-wizard}.tsx`
- Modify: `resources/js/pages/pack/index.tsx` (ljuštura Faze A)
- Test: `resources/js/features/pack/components/pack-page.test.tsx`

**Interfaces:**
- Consumes: Task 4 (`packChecks`, `packBlockReason`, `monophaseWarning`, `prefillForm`, `chatMeterNumber`, `formatPlaceName`, `footerText`, `FORMS_CHECKED_ON`, `nextStep`, `stepStatusLabel`, `PACK_STEPS`, `copy`), Task 5 (`loadDraft`); `apiGet`, `ApiError`; `useChatStore` iz `@/stores/chat` (samo čitanje); `SourceBadge`; `formatNumber`; Wayfinder `api.assessments.pack`, `api.parameters`, `assess.result`, `map`; `ParametersResponse`; layout Faze A (kako ga stranica dobija — Task 1).
- Produces:
  - `usePackData(assessmentId: string): { status: 'loading' | 'ready' | 'not_found' | 'failed'; pack: PackResponse | null; simplifiedMaxKw: number | null; retry: () => void }` — paralelno `apiGet` za `/pack` i `/api/parameters`; `ApiError` 404 → `not_found`; drugo → `failed`; pad parametara → `simplifiedMaxKw = null` (stranica radi dalje).
  - `PackPage({ assessment }: { assessment: string })` (default export `pages/pack/index.tsx`): `<Head>`, `PackHeader`, pa po stanju skelet (`Skeleton` u obliku forme i kartica), `PackUnavailable` (`not_found` | `failed` | `blocked` sa razlogom), ili `PackWizard`.
  - `PackWizard({ pack, simplifiedMaxKw, assessmentId })` — stanje `step: 1 | 2 | 3 | 4`, `form: PackFormState` (`loadDraft(id) ?? prefillForm(pack, todayIso(new Date()), chatMeterNumber(useChatStore.getState().context))`, jednom pri prvom renderu), `direction`; raspored 1440: lijevo kolona do 676 px (privacy notice iznad koraka 2–3, sadržaj koraka, dugmad desno, `footerText(FORMS_CHECKED_ON)` ispod), desno 420 px `PrefilledCard` pa `StepsCard`; 390: jedna kolona redom zaglavlje → stepper → sadržaj → dugmad → kartice → `footerText(FORMS_CHECKED_ON)` (kao `dokumentacija-cedis-390.png`).
  - `PackStepper({ step, onBack })` — 4 kruga sa linijama; završeni koraci (kvačica, `ink-950`) su dugmad za povratak; tekući `sun-500` sa brojem; budući sivi i onemogućeni; na 390 se ispisuje samo naziv tekućeg; animacija linije i sadržaja po MOTION §3.5.
  - `PrefilledCard({ pack })` — `<section aria-labelledby>` sa naslovom `Voltis je već popunio`; redovi iz `copy.prefilled` sa `SourceBadge` (`installed_kw.src`, `kwh_year.src`, `kwh_month.src`, `parcel_no.src`) i `pack.sources`; K.O. kroz `formatPlaceName`.
  - `StepsCard({ pack, progress, interactive, onToggle? })` — 7 koraka iz `copy.steps`, oznake iz `stepStatusLabel`; `interactive` se koristi u Task 12; ovdje `progress` = `emptyProgress()` (Task 12 ga zamjenjuje stvarnim).
  - `ConditionsStep({ pack, simplifiedMaxKw })` — `copy.conditions` (provjere sa kvačicom, upozorenje za monofazni, sadržaj paketa); dugme `Dalje`.

- [ ] **Step 1: Napiši testove koji padaju** (`vi.mock('@/lib/api')`; `apiGet` po URL-u vraća `packFixture()` i `@/fixtures/parameters.json`)

```tsx
it('shows conditions and what Voltis already filled', async () => {
  render(<PackPage assessment={packFixture().assessment_id} />);
  expect(await screen.findByRole('heading', { name: 'Dokumentacija za priključenje' })).toBeInTheDocument();
  expect(screen.getByText('Paket za CEDIS · do 16 kW')).toBeInTheDocument();
  expect(screen.getByText('Snaga 3,9 kW je do 16 kW: pojednostavljeni postupak')).toBeInTheDocument();
  const filled = within(screen.getByRole('region', { name: 'Voltis je već popunio' }));
  ['3,9 kW', 'sunce', 'paralelno sa mrežom', '0,4 kV', '4.994 kWh', '12 vrijednosti'].forEach((t) => expect(filled.getByText(t)).toBeInTheDocument());
  expect(screen.getByText('sljedeći korak')).toBeInTheDocument();
  expect(screen.getByText('Najkasnije 30 dana.')).toBeInTheDocument();
});
```

- `it('explains why there is no pack')` — `packFixture({ eligible: false, regime: 'net_billing', installed_kw: { value: 20 } })` → naslov `Za ovaj krov Voltis ne pravi paket`, tekst `overSimplified`, link `Nazad na procjenu` sa `href` = `assess.result.url(id)`; nema dugmeta `Dalje` ni `Napravi PDF-ove`. Isto za `building_type: 'apartment_building'` (tekst `apartment`).
- `it('handles unknown and failed assessments')` — `ApiError` 404 → `Procjena nije pronađena` + link `Nova procjena` (`map.url()`); 500 → `Podaci paketa nijesu stigli`, klik `Pokušaj ponovo` zove `apiGet` ponovo.
- `it('works without parameters')` — `/api/parameters` odbija → `Paket za CEDIS` bez `· do`, provjera `…u granici pojednostavljenog postupka`.
- `it('warns about a single-phase connection')` — `phases: 1` → tekst `monophaseWarning`.

- [ ] **Step 2: Pokreni — FAIL** (`npm run test -- resources/js/features/pack/components`)
- [ ] **Step 3: Implementiraj hook, komponente i stranicu** (po `dokumentacija-cedis-{1440,390}.png`; `PrivacyNotice` = tamna kartica `bg-ink-950` sa ikonicom katanca u `sun-500` kvadratu, statična)
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check`
- [ ] **Step 5: Commit** — `git add resources/js/features/pack resources/js/pages/pack && git commit -m "feat(pack): documentation page with conditions, prefilled fields and unavailable states"`

---

### Task 11: Koraci „Tehnički podaci" i „Lični podaci" sa nacrtom

**Files:**
- Create: `resources/js/features/pack/components/{technical-step,personal-step,address-fields}.tsx`
- Modify: `resources/js/features/pack/components/pack-wizard.tsx`
- Test: `resources/js/features/pack/components/{technical-step,personal-step}.test.tsx`

**Interfaces:**
- Consumes: Task 4 (`PackFormState`, `copy`), Task 5 (`validatePersonal`, `saveDraft`, `clearDraft`), Task 10 (`PackWizard`); shadcn `input`, `label`, `checkbox`, `radio-group`, `button`.
- Produces:
  - `TechnicalStep({ form, onChange, pack })` — polja iz `copy.technical` (generator u dvije kolone na 1440, jedna na 390); `converterControl` kao radio grupa (`grid` · `own` · `''`); uz parcelu i K.O. iz eMape `SourceBadge` `emapa`.
  - `PersonalStep({ form, onChange, errors, pack })` — kartica `Podnosilac zahtjeva (fizičko lice)` (Prezime | Ime oca, Ime; JMB sa ikonicom katanca, `inputMode="numeric"`, `maxLength={13}`, `autoComplete="off"`; `AddressFields` za stanovanje i objekat; telefon `type="tel"`; e-mail `type="email"`) i kartica `Priključak i datumi` (Broj brojila | Broj obračunskog mjernog mjesta; Planirano priključenje; Mjesto | Datum; checkbox nacrta).
  - `AddressFields({ legend, value, onChange, hint?, error? })` — `fieldset` sa `legend`, Ulica (široko) | Broj; Poštanski broj | Mjesto.
  - U `PackWizard`: svaka promjena forme dok je `saveDraft === true` → `saveDraft(id, form)`; isključivanje → `clearDraft(id)`; `Dalje` sa koraka 3 (`Napravi PDF-ove`) prvo `validatePersonal` — greške se prikazuju ispod polja (`aria-invalid`, `aria-describedby`), fokus na prvo neispravno, korak ostaje 3.

- [ ] **Step 1: Napiši testove koji padaju**
  - `personal-step`: `it('prefills the object address and planned connection')` — prvo otvaranje koraka 3 → `Mjesto` u adresi objekta `Podgorica`, `Planirano priključenje` `februar 2027.` (sa `vi.setSystemTime(new Date('2026-12-04T10:00:00Z'))`), `Datum` `4.12.2026.`, checkbox nacrta štikliran, tekst `Lokacija i parcela preuzete iz eMape. Dopuni ulicu i broj.`; `Broj brojila` prazan.
  - `it('prefills the meter number from the chat')` — prije render-a `useChatStore.setState({ context: { meterNumber: '87654321' } })` → na koraku 3 polje `Broj brojila` ima vrijednost `87654321`; sa `{ meterNumber: '' }` (preskočeno) → prazno; postojeći nacrt sa `meterNo '11112222'` ima prednost nad chatom. `afterEach`: `useChatStore.getState().reset()`, `localStorage.clear()`.
  - `it('blocks the PDF step on an invalid JMB')` — upiši `0101990210006`, klik `Napravi PDF-ove` → `JMB nije ispravan: provjeri cifre.`, polje ima `aria-invalid="true"` i fokus, korak 4 se ne prikazuje; ispravan `0101990210005` → prelazi na korak 4.
  - `it('keeps the draft without the JMB and restores it')` — upiši prezime `Đurović` i JMB → `localStorage['voltis-pack-draft:<id>']` sadrži `Đurović`, ne sadrži JMB; ponovni `render` stranice → prezime vraćeno, JMB prazan; isključi checkbox → ključ obrisan.
  - `technical-step`: upis `4,0` u `Prividna snaga Sng (kVA)` i izbor `vođeno preko mreže` ostaje u formi poslije `Nazad` pa `Dalje`.
- [ ] **Step 2: Pokreni — FAIL**
- [ ] **Step 3: Implementiraj**
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check`
- [ ] **Step 5: Commit** — `git add resources/js/features/pack && git commit -m "feat(pack): technical and personal data steps with local draft"`

---

### Task 12: Korak „Preuzimanje", praćenje koraka i provjera privatnosti

**Files:**
- Create: `resources/js/features/pack/hooks/use-pack-progress.ts`
- Create: `resources/js/features/pack/components/download-step.tsx`
- Modify: `resources/js/features/pack/components/{pack-wizard,steps-card}.tsx`
- Test: `resources/js/features/pack/hooks/use-pack-progress.test.ts`, `resources/js/features/pack/components/{download-step,privacy}.test.tsx`

**Interfaces:**
- Consumes: Task 4 (`PackProgress`, `emptyProgress`, `todayIso`), Task 5 (`saveGuestProgress`, `loadGuestProgress`), Task 6 (`loadPackFonts`), Task 7 (`toDocumentData`), Task 9 (`buildPack`, `PACK_FILES`, `packZipName`, `downloadBytes`); `apiGet`, `apiPost`, `apiPatch`, `ApiError`; `PacksResponse`, `PackRecord`, `PackUpdateRequest`; Wayfinder `api.packs.{index,store,update}`, `login`.
- Produces:
  - `usePackProgress(assessmentId: string): { mode: 'loading' | 'guest' | 'account'; progress: PackProgress; error: string | null; setStep: (key: PackStepKey, done: boolean, date: string | null) => Promise<void> }` — `apiGet<PacksResponse>(index)`: 200 → `account` (zapis sa istim `assessment_id` ili `null`), `ApiError` 401 → `guest` (`loadGuestProgress`); `setStep` mijenja stanje odmah; `guest` → `saveGuestProgress`; `account` → bez zapisa `apiPost(store, { assessment_id })`, pa `apiPatch(update(id), { step_status: { [key]: done ? 'done' : 'todo' }, dates: { [key]: done ? date : null } })`; greška → vraća prethodno stanje i `error = copy.steps.saveError`.
  - `DownloadStep({ data, onEdit })` — na ulazu `loadPackFonts()` + `buildPack(data, fonts, onFileReady)`; lista od 5 dokumenata sa `Pravim…`/`Gotovo` redom kako stižu (MOTION §3.5); `Preuzmi paket (ZIP)` → `downloadBytes(zip, packZipName(data.today), 'application/zip')`; po dokumentu `PDF`; `Uz zahtjev 001 ponesi:`; greška → `copy.download.failed` + `Pokušaj ponovo`; `Izmijeni podatke` → korak 3. Dugme `Napravi PDF-ove` u koraku 3 je onemogućeno dok gradnja traje (jedna gradnja po kliku).
  - `StepsCard` sa `interactive` (korak 4): po koraku `Označi kao urađeno` + `input type="date"` (podrazumijevano `todayIso(new Date())`) ili `Poništi`; ispod napomena `guest`/`account` iz `copy.steps` (gost: link `Prijava` = `login.url()`).
  - `PackWizard` koristi `usePackProgress` za `StepsCard` u svim koracima i za `toDocumentData`.

- [ ] **Step 1: Napiši testove koji padaju**
  - `use-pack-progress.test.ts`: `it('stores guest progress on this device')` — `apiGet` baca `ApiError` 401 → `mode 'guest'`; `setStep('submit_request', true, '2026-12-04')` → `localStorage['voltis-pack-progress:<id>']` sadrži `2026-12-04`, `apiPost`/`apiPatch` nijesu pozvani. `it('creates the record on the first change and patches it')` — `apiGet` → `{ packs: [] }`; `setStep` → `apiPost(store, { assessment_id })` pa `apiPatch(update(1), { step_status: { submit_request: 'done' }, dates: { submit_request: '2026-12-04' } })`; postojeći zapis → samo `apiPatch`. `it('rolls back on a failed save')` — `apiPatch` baca → `progress` kao prije, `error === 'Napredak nije sačuvan. Pokušaj ponovo.'`
  - `download-step.test.tsx` (`vi.mock('../pdf/build-pack')`, `vi.mock('../pdf/fonts')`): `onFileReady` za prva dva fajla → dva `Gotovo`, tri `Pravim…`; poslije svih → dugme `Preuzmi paket (ZIP)` zove `downloadBytes` sa `voltis-cedis-paket-2026-12-04.zip`; `buildPack` baca → `PDF-ovi nijesu napravljeni. Pokušaj ponovo.`
  - `privacy.test.tsx`: `it('never sends or stores personal data')` — prijavljen korisnik (`apiGet` index → zapis), prođi korake 1–4 sa `filledForm()` vrijednostima (prezime `Đurović`, JMB `0101990210005`, telefon `067 123 456`, ulica `Ulica Slobode`), označi korak 1 urađenim; zatim: `JSON.stringify` svih argumenata `apiGet`/`apiPost`/`apiPatch` ne sadrži nijednu od te četiri vrijednosti ni `ime@primjer.me`; `localStorage` ne sadrži JMB nigdje; `sessionStorage` je prazan za ključeve `voltis-pack-*`; `console.log`/`console.info` špijuni nijesu pozvani sa ličnim podacima; `buildPack` je pozvan sa podacima koji sadrže JMB (PDF ga ima, ali samo lokalno).
- [ ] **Step 2: Pokreni — FAIL** (`npm run test -- resources/js/features/pack`)
- [ ] **Step 3: Implementiraj**
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check`; `npm run build` (font se pojavljuje kao zaseban asset, ne u glavnom bundle-u: `ls public/build/assets | grep -i plex`)
- [ ] **Step 5: Ručna provjera** — `VITE_USE_FIXTURES=true npm run dev` (ili spojen `pvgis-assess` i procjena krova 2090/144): `https://voltis-cedis-pack.test/dokumentacija/<uuid>` na 1440 i 390 (DevTools) uporedi sa `dokumentacija-cedis-*.png`; prođi sva 4 koraka; otvori ZIP — 5 PDF-ova, slova č ć đ ispravna, podnožje na svakoj strani; u DevTools → Network nijedan zahtjev ne nosi JMB ni ime.
- [ ] **Step 6: Commit** — `git add resources/js/features/pack && git commit -m "feat(pack): download step, step tracking and privacy guard"`

---

### Task 13: Integracija i završna provjera

**Files:** – (provjera; ispravke samo u fajlovima toka; u `tests/Feature/Contract/` samo skidanje `->skip('tok: cedis-pack')`)

- [ ] **Step 1: Ugovorni testovi** — skini `->skip('tok: cedis-pack')` sa tri testa iz Task 1 Step 2; `php artisan test --compact tests/Feature/Contract` → PASS. Test koji pada zbog svoje pripreme (npr. procjena bez `pack_eligible`) se ne mijenja → `hc send t151 "tok cedis-pack: ugovorni test <ime> pada: <razlog>"` i čekaj.
- [ ] **Step 2: Cijeli put sa stvarnom procjenom** — `php artisan migrate:fresh --seed`; na `https://voltis-cedis-pack.test` napravi procjenu krova 2090/144 (potrošnja 5.000 kWh, 11 kW, trofazni) → „Pripremi dokumentaciju" → 4 koraka → ZIP. Prijavi se (magic link iz loga), označi korak 1 → `psql -d voltis_cedis-pack -Atc "select step_status->>'submit_request', dates->>'submit_request' from document_packs"` → `done|<danas>`; `select row_to_json(d)::text from document_packs d` ne sadrži ime ni JMB.
- [ ] **Step 3: Cijeli paket** — `php artisan test --compact` → sve PASS ili SKIPPED.
- [ ] **Step 4: Stil i statika** — `vendor/bin/pint --dirty --format agent`, `vendor/bin/phpstan analyse`, `npm run types:check`, `npm run test`, `npm run build` → bez grešaka.
- [ ] **Step 5: Vlasništvo** — `git diff --name-only main...HEAD` → samo putanje iz Global Constraints; `git diff main...HEAD -- tests/Feature/Contract` pokazuje samo uklonjene `->skip('tok: cedis-pack')`.
- [ ] **Step 6: Commit** (ako je nešto promijenjeno) — `git commit -am "chore(cedis-pack): unskip contract tests and final checks"`
- [ ] **Step 7: Javi** — `hc send t151 "tok cedis-pack: gotovo, stream/cedis-pack, /dokumentacija/{id} (4 koraka, ZIP sa 001, 002, Prilog 1, dopis, koraci; PDF u pregledaču, JMB nikad na serveru) + /api/packs* (samo step_status i dates)"`
