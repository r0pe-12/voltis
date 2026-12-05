# Tok `assess-ui` — Detalji krova i Procjena — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Napraviti stranice `/procjena` (Detalji krova: tip krova, nagib, potrošnja, priključak, popust, vrsta objekta) i `/procjena/{assessment}` (Procjena: preporučena snaga, proizvodnja, isplativost, CO₂, mjesečni grafikon, aktivirana pravila, sljedeći koraci), sa stanjima učitavanja, greške i zastarjelog rezultata, po dizajnu i nad JSON primjerima Faze A.

**Architecture:** Stranice u `resources/js/pages/assess/` su tanke: sklapaju komponente i hook-ove iz `resources/js/features/assess/`. Čista logika (parsiranje brojeva u crnogorskom formatu, orijentacija, model forme, pretvaranje u `AssessRequest`, priprema prikaza rezultata) je u `features/assess/lib/` i ima vitest testove bez DOM-a; komponente imaju testove sa `@testing-library/react`. Krov dolazi iz `useMapStore` (tok `map`) ili iz `sessionStorage`; forma se sinhronizuje u `useAssessmentStore.draft`; `POST /api/assess` ide kroz `@/lib/api`, a rezultat se pamti u `useAssessmentStore.result` i u `sessionStorage`, da `/procjena/{id}` radi i poslije osvježavanja.

**Tech Stack:** React 19, TypeScript, Inertia 3 (`router`, `Link`, `usePage`, `Head`), Wayfinder (`@/routes`), Tailwind v4 (tokeni iz `docs/design/tokens.json`), shadcn (`button`, `toggle-group`, `slider`, `skeleton`, `badge`), Recharts, `motion` (uvoz uvijek iz `motion/react`), zustand (store-ovi Faze A), vitest + jsdom + `@testing-library/react` + `@testing-library/jest-dom` (setup Faze A).

**Spec:** `docs/SPEC.md` §6.1 (krov, nagib, iskoristiva površina), §7 (pravila), §8 (isplativost), §12.1 (ekrani 2 i 3), §13 (kad se nudi paket); `docs/superpowers/specs/2026-12-04-voltis-design.md` §6.1–6.2 (`Sourced`, `POST /api/assess`), §10 (`stale`, 503), §12.2 (brojevi i izvori), §13 (CO₂ jedna vrijednost, ušteda sa PDV-om); plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 9 (rute, stranice, primjeri) i Task 10 (tipovi, `lib/api`, `lib/format`, `SourceBadge`, store-ovi, layout); dizajn `docs/design/export/{detalji-krova,procjena,stanje-ucitavanje,stanje-izvor-nedostupan}-{1440,390}.png`, `docs/design/MOTION.md` §3.3, §4, §5, `docs/design/tokens.json`, `docs/design/data/real-data.json`; tekstovi pravila iz `docs/superpowers/plans/2026-12-04-tok-rules.md`.

## Zahtjev za izmjenu ugovora — riješeno

Oba zahtjeva ovog toka su upisana u Fazu A; Task 1 samo provjerava da su primijenjeni. Otvorenih zahtjeva nema.

1. **`AssessResponse.inputs: AssessRequest`** (= `assessments.inputs`; u `assess.json` = `assess.request.json`). Služi za tekst preporuke sa korisnikovim brojevima („…koliko potrošiš (5.000 kWh) i manji je od tvoje priključne snage (11 kW)") i za „Izmijeni podatke", i kad procjena stiže iz `GET /api/assessments/{id}`.
2. **`ApiError.errors: Record<string, string[]>`** u `lib/api.ts` (= `errors` iz tijela odgovora 422, inače `{}`). Konstruktor je `new ApiError(status: number, message: string, errors: Record<string, string[]> = {})`. UI po `errors` zna da je 422 na `consumption.value` i poruku prikazuje ispod polja potrošnje.

**Ostalo iz ugovora (pinovi t151), plan ih samo koristi:**
- `AssessResponse.stale` i `AssessResponse.fetched_at` (ZIU-2 iz plana `pvgis-assess`); zastarjeli rezultat se prikazuje kao posljednji podatak sa datumom.
- `GET /api/assessments/{assessment}` → `AssessResponse` (`api.assessments.show`, ZIU-5) za `/procjena/{id}` poslije osvježavanja. Stranica `/procjena/{assessment}` dobija prop `assessment: string` (UUID), bez vezivanja modela.
- `AssessRequest.emapa_building_id?: number | null` (ZIU-1, dizajn spec §6.2): mapa ga upisuje u `useAssessmentStore.draft` za eMapa zgradu; ovaj tok ga šalje u `POST /api/assess` (`RoofTarget.emapaId`) **zajedno sa `polygon`** (obris eMape) — `polygon` je zabranjen samo uz `building_id` (odluka B3).
- **Nagib i strana krova (odluka M13, SPEC §6.1 t.7, FR-14):** `tilt_deg` se šalje samo kad ga je korisnik izabrao (`tiltTouched`), a `aspect_deg` samo kad je korisnik izričito okrenuo ili potvrdio stranu krova na mapi; inače oba idu kao `null` i server bira vrijednost i izvor (`param:default_tilt_sloped` / `pvgis`, `voltis` / `overture`). Pin Faze A: `useMapStore.aspectDeg` je **samo** strana koju je korisnik izričito okrenuo ili potvrdio, `null` = računa server; mapa poslije `select`/`finishDrawing` zove `setAspect(null)`, a u `draft.aspect_deg` upisuje istu vrijednost. Zato je `aspect_deg` u zahtjevu = `aspectDeg` iz store-a (ili iz nacrta), a Detalji ne prikazuju stranu krova koju korisnik nije postavio („računa se u procjeni").
- `roof_type` iz `useAssessmentStore.draft` (upisuje ga mapa prije prelaska na `/procjena`) ima prednost nad `suggestRoofType`, i kad se krov promijeni (plan `2026-12-04-tok-map.md`, tačka 3).
- Krov iz nacrta ima prednost nad trenutnim izborom na mapi: kad nacrt nosi krov (`building_id`, `emapa_building_id` ili `polygon`), a `useMapStore.selection` je druga zgrada (npr. „Izmijeni podatke" na starijoj procjeni), Detalji rade nad krovom iz nacrta (`resolveRoofTarget`, Task 3).
- `AssessResponse.recommendation.variants: { side: 'istok' | 'zapad'; aspect_deg: number; kwh_year: Sourced<number> }[]` (odluka M15, R6; prazna lista kad R6 ne važi; računa `pvgis-assess` kao `kwh_year × forAspect(±90) ÷ forAspect(trenutni)`, izvor `param:orientation_yield_east_30` / `param:orientation_yield_west_30` — odluka N12). Procjena ih prikazuje kad lista nije prazna (Task 7).
- Store akcije (Faza A Task 10): `useMapStore.select(building)`, `setAspect(deg | null)`, `clear()` (briše izbor i `aspectDeg`), `finishDrawing(polygon)`; `useAssessmentStore.setDraft(patch)` je **plitko spajanje**, `reset()` briše i `draft` i `result`.
- Testno okruženje (Faza A, odluka B2): `resources/js/test/setup.ts` uvozi `@testing-library/jest-dom/vitest`, radi `afterEach(cleanup)` i dodaje jsdom dodatke (`ResizeObserver`, `IntersectionObserver`, `matchMedia`, pointer capture, `scrollIntoView`). Tok ne pravi svoje dodatke za te stvari.
- `VITE_USE_FIXTURES` prepoznaje i putanje sa parametrima (`/api/assessments/:assessment` → `assess.json`).
- 422 na `consumption.value` za račun bez potvrđenih tarifa (T1): poruka ispod polja i dugme `Unesi u kWh`.
- „Sačuvaj i prati" (dizajn spec §6.3, plan `2026-12-04-tok-auth-roofs.md`): prijavljen → `POST /api/roofs` sa `RoofStoreRequest = { assessment_id }`; gost → `/prijava?assessment=<uuid>`, a dalje (email, potvrda prijave, čuvanje krova, `/moj-krov`) vodi `auth-roofs`.
- CO₂ je jedna vrijednost (IFI faktor), bez raspona.
- `BuildingAtResponse.geometry` je uvijek `Polygon` (plan `buildings-import`, zahtjev 3).

## Global Constraints

- Tok mijenja **samo** `resources/js/pages/assess/` i `resources/js/features/assess/`. Jedine dozvoljene izmjene fajlova Faze A su u posljednjem zadatku (skidanje `->skip('tok: assess-ui')` i brisanje redova `// tok: assess-ui`, ako postoje). `contracts.ts`, `fixtures/`, `stores/`, `lib/api.ts`, `lib/format.ts`, `components/` (uključujući `source-badge.tsx` i `ui/*`), `layouts/`, `app.tsx`, `app.css`, `vite.config.ts`, `package.json` se samo čitaju. Nema novih npm paketa.
- Prije koda aktiviraj skill-ove `inertia-react-development`, `wayfinder-development` i `tailwindcss-development`.
- Tekst za korisnika je na crnogorskom (latinica, ijekavica) i tačno kao u sekciji **Tekstovi** ispod; svi tekstovi žive u `features/assess/copy.ts`. Kod, imena i komentari su na engleskom.
- Brojevi kroz `formatNumber` iz `@/lib/format` (`sr-Latn-ME`): kWh, €, kg, kWh po kWp i m² bez decimala osim površine (2 decimale: 159,93); kWp i kW najviše 1 decimala bez nule na kraju (3,9; 11) i emisioni faktor najviše 3 (0,739) kroz `formatCompact` (Task 2); stepeni bez decimala; rok povrata 1 decimala. Datum `formatDate` iz `@/lib/format`, vrijeme `formatTime` (Task 2), oba u `Europe/Podgorica`.
- **Nema konstanti ni izmišljenih vrijednosti:** frontend ne računa proizvodnju, uštedu, najveću snagu krova ni pragove; svaki broj dolazi iz odgovora API-ja ili iz `GET /api/parameters`. `null` se prikazuje kao „—" uz stanje („čeka potvrdu tarife", „nepotvrđeno", „čeka parametar", „računa se u procjeni"), nikad kao 0. Podrazumijevani nagib i stranu krova bira server, pa ih forma ne šalje dok ih korisnik ne izabere (M13). Dozvoljene UI konstante: ponuđeni nagibi 10/20/30/40°, klizač 0–60°, korak napretka 800 ms, pravila R1–R3 uvijek vidljiva u skraćenoj listi, spisak ključeva tarifa koje traži konverter računa (`TARIFF_KEYS`, Task 4).
- Uz svaki broj stoji `<SourceBadge>` (FR-14) kad je njegov `src` u rječniku izvora; vrijednost koja čeka tarifu dobija oznaku „nepotvrđeno". Rječnik izvora je stvaran (odluka M14): na Detaljima `roofSources(target, index)` = `sources` zgrade iz `GET /api/buildings/at` + izvori parametara + opis `user` (strana krova koju je korisnik postavio na mapi) istim tekstom kao tok `map` (Task 4); na Procjeni `result.sources`. Test ne smije sam dodati izvor koji produkcija nema.
- Pregledač zove samo naš API kroz `@/lib/api` (`apiGet`, `apiPost`). Putanje stranica i API-ja iz Wayfinder-a (`@/routes`, `.url()`), nikad ručno pisani URL. U planu `api.assess`, `assess.result`, `pack` … označavaju Wayfinder rutu tog imena (tačan uvoz po Task 1).
- Tokeni: samo Tailwind klase iz tokena Faze A (`bg-sun-500`, `text-ink-950`, `bg-card`, `border-border`, `font-display`, `font-mono`, `rounded-lg`, `shadow-md` …); bez heks boja u komponentama.
- Kretanje po `MOTION.md` §3.3: animira se samo `opacity` i `transform`; uz `prefers-reduced-motion` (`useReducedMotion()` iz `motion/react`) sve je odmah u krajnjem stanju, skelet ne pulsira; brojači imaju vizuelno skriven konačan tekst, a animirani prikaz `aria-hidden`.
- Responzivno po okvirima 1440 i 390; mete dodira najmanje 44 × 44 px; forma radi samo tastaturom (radio grupe, `fieldset`/`legend`, greške preko `aria-describedby`).
- Testovi: vitest + jsdom + `@testing-library/react` (`fireEvent`; `user-event` nije instaliran) + jest-dom matcher-i. Nijedan test ne ide na mrežu: `@/lib/api` i `router` iz `@inertiajs/react` se mockuju (`vi.mock`). jest-dom, čišćenje DOM-a poslije svakog testa i jsdom dodatke za Radix/motion daje setup Faze A (`resources/js/test/setup.ts`); tok ne pravi svoje dodatke ni `test-support/dom.ts`. Store-ovi se u testovima pune njihovim akcijama (`select`, `setAspect`, `finishDrawing`, `setDraft`), a prije svakog testa `useMapStore.getState().clear()` i `useAssessmentStore.getState().reset()`.
- Rad nad primjerima: dok `pvgis-assess` nije spojen, ručna provjera ide sa `VITE_USE_FIXTURES=true` (Faza A `lib/api.ts`).

**Pretpostavljena polja ugovora** (provjera u Task 1; ako se ime razlikuje, u kodu i testovima važi `contracts.ts`):

| Tip / store | Polja koja plan koristi |
|---|---|
| `AssessRequest` | `building_id`, `emapa_building_id`, `polygon`, `roof_type`, `tilt_deg`, `aspect_deg`, `consumption {kind, value, values}`, `connection_kw`, `phases`, `has_discount`, `building_type`, `overrides {kwp, price_per_kwp, usable_factor, panel_wp_per_m2}` |
| `AssessResponse` | `id`; `roof.{area_m2, usable_area_m2, max_kwp, aspect_deg, tilt_deg}` (`Sourced`), `roof.centroid`, `roof.in_montenegro`; `production.{kwp, kwh_year, kwh_month, specific_yield}`; `recommendation.{kwp, regime, pack_eligible, rules[{id, fired, title, explanation, basis}], warnings: string[], variants: {side, aspect_deg, kwh_year}[]}`; `economics: {investment, savings_year, payback_years, co2_kg_year} | null` (van CG cijeli objekat `null`, odluka M11); `sources`; `fetched_at`, `stale`, `inputs: AssessRequest` |
| `BuildingAtResponse` | `source`, `geometry` (uvijek `Polygon`), `building_class` (Overture `class`; eMapa `null`), `area_m2: Sourced<number> \| null` (src `emapa` \| `voltis`), `height_m`, `num_floors: Sourced<number> \| null`, `roof_shape`, `roof_code`, `roof_direction_deg`, `parcel {id, parcel_no, cadastral_municipality, municipality}` (Overture: `null`; eMapa K.O. velikim slovima, npr. `PODGORICA III`), `building_id`, `emapa_id`, `sources` |
| `ParametersResponse` | `parameters: ParameterItem[]`, `ParameterItem = { key, value: number \| null, unit, valid_from, valid_to, source: SourceInfo }` |
| `ApiError` | `constructor(status: number, message: string, errors: Record<string, string[]> = {})`; polja `status`, `message`, `errors` |
| `useMapStore` | `selection` (`{kind:'building', building}` \| `{kind:'drawn', polygon}` \| `null`), `aspectDeg` (samo strana koju je korisnik izričito okrenuo/potvrdio; `null` = računa server), `select(building)`, `setAspect(deg \| null)`, `clear()`, `finishDrawing(polygon)` |
| `useAssessmentStore` | `draft: Partial<AssessRequest>` (mapa upisuje `building_id`, `emapa_building_id`, `polygon`, `roof_type` i `aspect_deg` = `useMapStore.aspectDeg`, dakle `null` kad korisnik nije okretao), `result: AssessResponse \| null`, `setDraft(patch)` (plitko spajanje), `setResult`, `reset()` (briše `draft` i `result`) |

## Tekstovi (`features/assess/copy.ts`)

`{x}` je umetnuta vrijednost. Isti tekst se ne piše na dva mjesta.

| Ključ | Tekst |
|---|---|
| `stepper` | `Krov` · `Detalji` · `Procjena` |
| `details.title` | `Detalji krova` |
| `details.subtitle` | dijelovi spojeni sa ` · `: `K.O. {ko}` (ako ima parcelu), `krov {površina} m²` (ako je poznata), `gleda na {strana}` (ako je poznat azimut; ravan krov: `paneli gledaju na jug`); bez parcele i površine: `Nacrtani krov` za `drawn`, inače `Zgrada sa mape`; K.O. ide kroz `formatPlaceName` (Task 3) |
| `roofType` | naslov `Tip krova`; `Ravan` / `paneli na nosačima`; `Jednovodni` / `jedna kosa ploha`; `Dvovodni` / `dvije plohe, sljeme`; telefon: `Ravan`, `Jednovod.`, `Dvovodni`; greška `Izaberi tip krova.` |
| `tilt` | naslov `Nagib krova`; pomoć `Izaberi sličicu najbližu svom krovu. Ne moraš znati tačan ugao.`; kartice `10°`/`blag`, `20°`/`umjeren`, `30°`/`najčešći`, `40°`/`strm`; klizač `ili unesi tačan nagib`; ravan krov: naslov `Nagib panela na nosačima`, pomoć `Ako ne izabereš, Voltis uzima najbolji nagib za tvoje mjesto (PVGIS).`, vrijednost `najbolji (PVGIS)`, dugme `Vrati na najbolji`; kosi krov bez podrazumijevanog nagiba: vrijednost `podrazumijevano (Voltis)` |
| `consumption` | naslov `Potrošnja struje`; pomoć `Sa računa. Dovoljan je jedan od tri načina.`; segmenti `Godišnje (kWh)` · `Mjesečni račun (€)` · `12 mjeseci` (telefon `Godišnje` · `Račun €` · `12 mj.`); `Godišnja potrošnja` / `Zbir 12 računa ili podatak sa godišnjeg obračuna.`; `Prosječan mjesečni račun` / `Iznos sa računa, sa PDV-om.`; napomena kad tarife čekaju potvrdu `Iz računa još ne možemo izračunati kWh: tarife čekaju potvrdu. Ako možeš, upiši potrošnju u kWh.`; `Potrošnja po mjesecima` / `Prepiši kWh sa 12 posljednjih računa.`; greške `Upiši godišnju potrošnju u kWh, broj veći od 0.`, `Upiši iznos računa u eurima, broj veći od 0.`, `Upiši potrošnju za svih 12 mjeseci; zbir mora biti veći od 0.`; dugme `Unesi u kWh` (u režimu računa, uz napomenu o tarifama ili grešku servera); greška servera za `consumption.value` (422) se prikazuje doslovno, bez prevoda |
| `connection` | naslov `Priključak`; pomoć `Podaci sa računa ili iz ugovora o priključenju.`; `Priključna snaga` / `Najveća snaga koju priključak smije da povuče. Piše na računu.`; `Vrsta priključka`: `Monofazni` · `Trofazni` / `Piše na računu ili na brojilu.`; greške `Upiši priključnu snagu u kW, broj veći od 0.`, `Izaberi vrstu priključka.` |
| `household` | `Imaš popust na struju?`: `Ne` · `Da`; `Vrsta objekta`: `Porodična kuća` (`house`), `Stambena zgrada sa više stanova` (`apartment_building`), `Drugo` (`other`) |
| `advanced` | dugme `Napredno: tvoje vrijednosti (nije obavezno)`; `Snaga sistema koju želiš` kWp / `Prazno = Voltis preporučuje.`; `Cijena po kWp iz tvoje ponude` € / `Prazno = {cijena} €/kWp iz parametara.` (bez vrijednosti: `Prazno = vrijednost iz parametara.`); `Iskoristivi dio krova` % / `Dio krova na koji staju paneli.`; `Snaga panela po m²` Wp/m² / `Iz deklaracije panela.`; greške `Upiši broj veći od 0.`, `Upiši procenat od 1 do 100.` |
| `summary` | `Površina krova`, `Najveća snaga krova`, `Strana krova`, `Promijeni na mapi`; nepoznato `računa se u procjeni`; ravan krov `jug · paneli na nosačima`; azimut koji je korisnik postavio `{strana} · {°}°`; sličica `Krov gleda na {strana}`, bez azimuta `Obris krova` |
| `cta` | `Izračunaj procjenu`; ispod `Bez prijave. Rezultat stiže za nekoliko sekundi.` |
| `empty` | `Prvo izaberi krov` / `Klikni svoju zgradu na mapi ili nacrtaj krov, pa se vrati ovdje.` / dugme `Otvori mapu` |
| `calculating` | `Računam procjenu…`; koraci `Površina i strana krova`, `Horizont terena (PVGIS)`, `Proizvodnja po mjesecima (PVGIS)`, `Pravila i isplativost`; ispod `Obično traje manje od 5 s.` |
| `failure` | `unavailable`: `Procjena trenutno nije moguća` / `PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Ništa ne izmišljamo — pokušaj ponovo za nekoliko minuta.`; `throttled`: `Previše procjena za kratko vrijeme` / `Sačekaj minut pa pokušaj ponovo.`; `invalid`: `Provjeri unesene podatke` / poruka servera; `failed`: `Procjena nije stigla` / `Provjeri vezu sa internetom i pokušaj ponovo.`; dugme `Pokušaj ponovo` |
| `result.header` | nadnaslov `Procjena · {datum} u {vrijeme}` (CSS `uppercase`); naslov `Procjena za tvoj krov`; podnaslov `Parcela {broj}, K.O. {ko} · ` (ako je poznata) + `{tip} krov, nagib {n}°, gleda na {strana}` (`ravan`/`jednovodni`/`dvovodni`); dugme `Izmijeni podatke` |
| `result.hero` | `Preporučena snaga sistema`; jedinica `kWp`; ispod `kWp je snaga panela na punom suncu.`; čipovi `net_metering` → `neto mjerenje`, `pojednostavljeni postupak`; `net_billing` → `neto obračun`, `redovni postupak`; `out_of_scope` → `van obima Voltisa` |
| `result.heroText` | ograničenje: bez ograničenja `Ovoliki sistem godišnje proizvede otprilike koliko potrošiš{ (X kWh)}` + (R3 `false`) ` i manji je od tvoje priključne snage (Y kW)` + `.`; R2 `true` → `Snaga je ograničena veličinom krova.`; R3 `true` → `Snaga je ograničena tvojom priključnom snagom (Y kW).`; `overrides.kwp` → `Ovo je snaga koju si sam izabrao.`; režim: `net_metering` → `Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.`; `net_billing` → `explanation` pravila R5; `out_of_scope` → prvo upozorenje ili `Ovaj sistem je van obima Voltisa.` |
| `result.tiles` | `Godišnja proizvodnja` kWh / `{x} kWh po kWp panela`; `Investicija` € / `oko {x} €/kWp` (bez vrijednosti `čeka cijenu`); `Godišnja ušteda` € / `sa PDV-om` (bez vrijednosti `čeka potvrdu tarife`); `Rok povrata` `god.` / `investicija ÷ ušteda` (bez vrijednosti `zavisi od uštede`); `Ušteda CO₂` `kg/god.` / `faktor {x} kg po kWh`; krov van CG (`economics === null`): opis sve četiri ekonomske pločice je `ne važi van Crne Gore` |
| `result.variants` | naslov `Istočna i zapadna varijanta`; redovi `Istok` / `Zapad` sa `{kWh} kWh godišnje` |
| `sources` | opis izvora koji pregledač sam dodaje, isti tekst kao tok `map`: `user` → `Tvoj izbor na mapi` |
| `result.chart` | `Proizvodnja po mjesecima` / `kWh · klimatski prosjek 2005–2023`; mjeseci `jan feb mar apr maj jun jul avg sep okt nov dec` (telefon `j f m a m j j a s o n d`); ispod, samo uz paket: `Ovih 12 vrijednosti ide i u CEDIS obrazac 153-DEV-001.` |
| `result.rules` | `Zašto {kWp} kWp?` / `Aktivirana pravila ekspertnog sistema`; statusi `aktivirano`, `nije aktivirano`, `čeka parametar`; red osnova `Osnov · {basis}` (+ ` · čeka parametar` za `fired: null`); dugme `Prikaži svih {n} pravila` / `Prikaži manje`; upozorenja naslov `Upozorenja` |
| `result.next` | `Sačuvaj i prati` / `Prijava emailom, bez lozinke. Svaki dan poredimo očekivano, izmjereno i stvarno.` / dugme `Sačuvaj i prati` (u toku `Čuvam…`; greška `Krov nije sačuvan. Pokušaj ponovo.`); `Pripremi dokumentaciju` / `Obrasci 153-DEV-001, 153-DEV-002 i Prilog 1, popunjeni tehničkim podacima ovog krova.` / dugme `Pripremi dokumentaciju`; zgrada: `Zgrada sa više stanova` / `explanation` pravila R12 |
| `result.stale` | `PVGIS trenutno ne odgovara` / `Prikazujemo posljednju sačuvanu procjenu od {datum} u {vrijeme}. Ništa ne izmišljamo.` / `Pokušaj ponovo` |
| `result.notFound` | `Ova procjena nije dostupna` / `Možda je link pogrešan ili je procjena napravljena u drugom pregledaču.` / dugme `Nova procjena` |

## Review Focus

1. **Broj u crnogorskom formatu** — korisnik upiše „5.000" kWh ili „3,9" kW; mora otići 5000 i 3,9, ne 5 ni greška. → testovi u Task 2 i Task 6.
2. **Osvježena stranica ili link `/procjena/{id}` bez stanja u memoriji** — procjena iz `sessionStorage` ili API-ja, inače stanje „Ova procjena nije dostupna"; nikad prazan ekran ni pad. → Task 4 i Task 8.
3. **`null` i `needs_source`** (ušteda, rok povrata, najveća snaga krova, R2 `fired: null`) — „—" uz „nepotvrđeno"/„čeka parametar", nikad „0 €", „NaN" ni brojač. Seed P1 i showcase primjer više nemaju ta stanja (tarife i parametri panela imaju vrijednost, R2 je `false`), pa ih testovi sami postavljaju (odluka P5). → Task 5 i Task 7.
4. **PVGIS ne odgovara (503), throttle (429), 422 na potrošnji, dupli klik** — jedna poruka na crnogorskom (422 na `consumption.value` ispod polja potrošnje, uz `Unesi u kWh` za račun), unos ostaje, ide tačno jedan zahtjev; zastarjeli rezultat (`stale`) nosi datum. → Task 4, Task 6 i Task 8.
5. **Krov van CG, zgrada sa više stanova, snaga iznad priključka** — nema dugmeta „Pripremi dokumentaciju"; za zgradu stoji objašnjenje R12. → Task 7 i Task 8.

6. **Nagib i strana krova koje korisnik nije dirao** — zahtjev nosi `tilt_deg: null` i `aspect_deg: null` (server bira i označava izvor); izabran nagib i okrenuta strelica idu kao `user`. → Task 3 i Task 6.

Dodatno pokriveno u zadacima: ravan krov ne šalje azimut (Task 3), izbor druge zgrade briše stari tip krova (Task 6), „Izmijeni podatke" ostaje na krovu te procjene i kad je na mapi izabrana druga zgrada (Task 3 i Task 6), K.O. iz eMape velikim slovima se prikazuje kao „Podgorica III" (Task 3), prazan mjesec u unosu po mjesecima (Task 3).

---

### Task 1: Provjera okruženja toka

**Files:** – (samo provjera, bez commit-a)

- [ ] **Step 1:** `git merge-base --is-ancestor faza-a HEAD && git branch --show-current` → `stream/assess-ui`.
- [ ] **Step 2:** `php artisan test --compact` → sve PASS ili SKIPPED; `npm run types:check && npm run test && npm run build` → prolaze.
- [ ] **Step 3:** `sed -n '1,400p' resources/js/types/contracts.ts` — zapiši tačna imena polja tipova iz tabele „Pretpostavljena polja ugovora". `AssessResponse` ima `fetched_at`, `stale`, `inputs` i `recommendation.variants`; `AssessRequest` ima `emapa_building_id`; `BuildingAtResponse` ima `building_class`, a `area_m2` i `num_floors` su `Sourced<number> | null`; postoji `RoofStoreRequest` sa `assessment_id`; `ParametersResponse` je `{ parameters: ParameterItem[] }`; `ApiError` ima konstruktor `(status, message, errors = {})`. `AssessResponse.economics` je `… | null` (odluka M11: van CG cijeli objekat `null`). Ako nešto od ovoga fali, idi na Step 8 (javi i stani). Svako odstupanje upiši na vrh svog radnog dnevnika i koristi imena iz `contracts.ts`.
- [ ] **Step 4:** `ls resources/js/fixtures/ && grep -c '' resources/js/fixtures/{assess,assess.request,buildings-at.emapa,buildings-at.overture,parameters}.json` → svih pet postoji.
  - `assess.request.json` je tačno pin Faze A: `building_id: null`, `emapa_building_id: 173393`, `polygon` = `outline_lonlat` (7 decimala), `roof_type: "gable"`, `tilt_deg: null`, `aspect_deg: null`, `consumption {kwh_year, 5000, null}`, `connection_kw: 11`, `phases: 3`, `has_discount: false`, `building_type: "house"`, sva četiri `overrides` `null`.
  - `assess.json` (stvarni ishod za taj zahtjev, po primjeru plana `pvgis-assess`) sadrži `4994`, `1280.4`, `5070`, `3691` i 12 mjesečnih vrijednosti (`246` … `219`); `inputs` je jednak `assess.request.json`; `economics.savings_year.value` je `508.23`, `payback_years.value` `10`, `breakdown.status` `complete` (seed P1, skripta `review/economics_reference.py`); `roof.max_kwp.value` je `25.2`, R2 `fired: false`; `co2_kg_year.src` je `param:emission_factor_ifi`; `recommendation.variants` je `[]`; `fetched_at` je `2026-12-04T09:45:49Z`; ključevi `sources` uključuju `voltis` i `emapa`.
  - `buildings-at.emapa.json` ima `parcel.cadastral_municipality: "PODGORICA III"`, `area_m2.src: "emapa"`, `sources` samo sa `emapa`; `buildings-at.overture.json` ima `building_class`, `num_floors` i `area_m2.src: "voltis"`.
  - `parameters.json` sadrži ključeve `price_per_kwp` (vrijednost 1300, `needs_source: false`), `default_tilt_sloped` (30), `usable_factor`, `panel_wp_per_m2`, `discount_rate_a`, sve ključeve iz `TARIFF_KEYS` (Task 4) i bar jedan `fixed_fee_monthly_le_*` (ako fali neki, Task 4 test gradi `ParametersResponse` sam).
- [ ] **Step 5:** `sed -n '1,200p' resources/js/stores/{map,assessment}.ts resources/js/lib/{api,format}.ts resources/js/components/source-badge.tsx resources/js/test/setup.ts` → postoje `useMapStore` (`select`, `setAspect`, `clear`, `finishDrawing`), `useAssessmentStore` (`setDraft` plitko spaja, `reset` briše `draft` i `result`), `apiGet`, `apiPost`, `ApiError`, `formatNumber`, `formatDate`, `SourceBadge` sa potpisima iz Faze A Task 10; `setup.ts` uvozi `@testing-library/jest-dom/vitest`, ima `afterEach(cleanup)` i jsdom dodatke, a `vite.config.ts` ga ima u `test.setupFiles`. Zapiši kako `lib/api.ts` bira primjer u režimu `VITE_USE_FIXTURES`.
- [ ] **Step 6:** `cat resources/js/pages/assess/{details,result}.tsx resources/js/app.tsx routes/web/pages.php` → ljušture postoje; zapiši kako stranica dobija layout i props (`result` dobija `assessment: string`, bez vezivanja modela). `ls resources/js/routes resources/js/routes/api` → postoje `map`, `assess.details`, `assess.result`, `pack`, `login`, `roofs.show`, `sources`, `api.assess`, `api.parameters`, `api.roofs.store`, `api.assessments.show`.
- [ ] **Step 7:** `grep -n "auth" app/Http/Middleware/HandleInertiaRequests.php` → dijeli se `auth.user` (ili `null`). `ls resources/js/components/ui/` → postoje `button`, `toggle-group`, `slider`, `skeleton`, `badge`.
- [ ] **Step 8:** `grep -rn "tok: assess-ui" tests/` → zapiši nalaze (očekuje se nijedan). Ako bilo koji korak 3–7 pokaže da nešto iz Faze A fali, stani i javi: `hc send t151 "tok assess-ui: Task 1, nedostaje <šta>"`.

---

### Task 2: Brojevi, vrijeme i orijentacija

**Files:**
- Create: `resources/js/features/assess/lib/numbers.ts`, `resources/js/features/assess/lib/datetime.ts`, `resources/js/features/assess/lib/orientation.ts`
- Test: `resources/js/features/assess/lib/numbers.test.ts`, `datetime.test.ts`, `orientation.test.ts`

**Interfaces:**
- Consumes: `formatDate(iso: string): string` iz `@/lib/format`.
- Produces:
  - `parseLocaleNumber(input: string): number | null`
  - `formatCompact(value: number, maxDecimals: number): string` — `Intl.NumberFormat('sr-Latn-ME', { maximumFractionDigits: maxDecimals })`
  - `formatInputNumber(value: number): string` — `formatCompact(value, 2)`
  - `formatTime(iso: string): string` — `HH:mm` u `Europe/Podgorica` (`Intl.DateTimeFormat`, `hourCycle: 'h23'`)
  - `formatDateTime(iso: string): string` — `` `${formatDate(iso)} u ${formatTime(iso)}` ``
  - `type AspectLabel = 'jug' | 'jugozapad' | 'zapad' | 'sjeverozapad' | 'sjever' | 'sjeveroistok' | 'istok' | 'jugoistok'`
  - `aspectLabel(aspectDeg: number): AspectLabel` — sektor `((Math.round(aspectDeg / 45) % 8) + 8) % 8` u redu `jug, jugozapad, zapad, sjeverozapad, sjever, sjeveroistok, istok, jugoistok`
  - `aspectToCompass(aspectDeg: number): number` — `(aspect + 180) mod 360`, rezultat u [0, 360)
  - `arrowVector(aspectDeg: number): { x: number; y: number }` — jedinični vektor u SVG koordinatama (y nadolje, sjever gore): `x = sin(c)`, `y = −cos(c)`, `c` = kompas u radijanima
  - `outlinePath(ring: [number, number][], size: number, padding = 12): string` — SVG `d` (`M … L … Z`) obrisa `[lng, lat]`, projekcija `x = lng · cos(lat₀)`, `y = −lat` (`lat₀` = srednja širina), skalirano da veća strana stane u `size − 2·padding` i centrirano

- [ ] **Step 1: Napiši testove koji padaju**

```ts
// numbers.test.ts
it.each([
  ['5.000', 5000], ['5000', 5000], ['3,9', 3.9], ['1.234,5', 1234.5], [' 11 ', 11],
  ['3.9', 3.9], ['1.234.567', 1234567], ['45,50', 45.5],
])('parses %s', (input, expected) => expect(parseLocaleNumber(input)).toBe(expected));
it.each(['', 'abc', '5.000 kWh', '1,2,3', '12.34.5'])('rejects %s', (input) =>
  expect(parseLocaleNumber(input)).toBeNull());
it('formats input numbers', () => {
  expect(formatCompact(11, 1)).toBe('11');
  expect(formatCompact(3.905, 1)).toBe('3,9');
  expect(formatCompact(0.739, 3)).toBe('0,739');
  expect(formatInputNumber(5000)).toBe('5.000');
  expect(formatInputNumber(3.9)).toBe('3,9');
  expect(parseLocaleNumber(formatInputNumber(45.5))).toBe(45.5);
});

// datetime.test.ts
it('shows Podgorica time', () => {
  expect(formatTime('2026-12-04T09:45:49Z')).toBe('10:45');
  expect(formatTime('2026-07-01T12:00:00Z')).toBe('14:00');
  expect(formatDateTime('2026-12-04T09:45:49Z')).toBe(`${formatDate('2026-12-04T09:45:49Z')} u 10:45`);
});

// orientation.test.ts
it.each([[54, 'jugozapad'], [-2, 'jug'], [-90, 'istok'], [90, 'zapad'], [180, 'sjever'],
  [-180, 'sjever'], [-135, 'sjeveroistok'], [135, 'sjeverozapad'], [-45, 'jugoistok']])(
  'labels %s as %s', (aspect, label) => expect(aspectLabel(aspect)).toBe(label));
it('converts to compass', () => {
  expect([54, 0, -90, 180, -180].map(aspectToCompass)).toEqual([234, 180, 90, 0, 0]);
});
it('points the arrow down-left for the showcase roof', () => {
  const v = arrowVector(54);
  expect(v.x).toBeCloseTo(-0.809, 3);
  expect(v.y).toBeCloseTo(0.588, 3);
  expect(arrowVector(0).y).toBeCloseTo(1, 6); // jug = dolje
});
it('draws a metric square as a square', () => {
  const lat = 42.44, dLat = 0.001, dLng = 0.001 / Math.cos((lat * Math.PI) / 180);
  const d = outlinePath([[19.26, lat], [19.26 + dLng, lat], [19.26 + dLng, lat + dLat], [19.26, lat + dLat], [19.26, lat]], 120);
  const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
  const xs = nums.filter((_, i) => i % 2 === 0), ys = nums.filter((_, i) => i % 2 === 1);
  expect(d.startsWith('M')).toBe(true);
  expect(d.endsWith('Z')).toBe(true);
  expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(Math.max(...ys) - Math.min(...ys), 0);
  expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(12);
  expect(Math.max(...xs, ...ys)).toBeLessThanOrEqual(108);
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npx vitest run resources/js/features/assess/lib` → „Failed to resolve import".
- [ ] **Step 3: Implementiraj potpise iz Interfaces.** `parseLocaleNumber`: ukloni razmake (i ` `); `^-?\d{1,3}(\.\d{3})+(,\d+)?$` → izbaci tačke, zarez u tačku; inače `^-?\d+(,\d+)?$` → zarez u tačku; inače `^-?\d+\.\d+$` → tačka je decimalna; sve ostalo `null`.
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add resources/js/features/assess/lib && git commit -m "feat(assess-ui): locale numbers, Podgorica time and roof orientation helpers"`

---

### Task 3: Krov, model forme i čuvanje u sesiji

**Files:**
- Create: `resources/js/features/assess/copy.ts` (sekcija Tekstovi)
- Create: `resources/js/features/assess/lib/roof-target.ts`, `resources/js/features/assess/lib/details-form.ts`, `resources/js/features/assess/lib/session.ts`
- Create: `resources/js/features/assess/test-support/showcase.ts`
- Test: `resources/js/features/assess/lib/roof-target.test.ts`, `details-form.test.ts`, `session.test.ts`

**Interfaces:**
- Consumes: `parseLocaleNumber`, `formatInputNumber` (Task 2); tipovi `AssessRequest`, `AssessResponse`, `BuildingAtResponse`, `SourceInfo`, `Sourced`; `useMapStore` (tip `selection`).
- Produces:
  - `type RoofType = 'flat' | 'mono' | 'gable'`; `type BuildingType = 'house' | 'apartment_building' | 'other'`
  - `type RoofTarget = { source: 'emapa' | 'overture' | 'drawn'; buildingId: string | null; emapaId: number | null; polygon: GeoJSON.Polygon | null; outline: [number, number][] | null; aspectDeg: number | null; areaM2: number | null; areaSrc: string | null; numFloors: number | null; buildingClass: string | null; roofShape: string | null; roofCode: string | null; parcel: { parcelNo: string; cadastralMunicipality: string; municipality: string } | null; sources: Record<string, SourceInfo> }` — `aspectDeg` je, kao `useMapStore.aspectDeg`, samo strana koju je korisnik izričito okrenuo ili potvrdio (izvor `user`); `null` = računa server.
  - `formatPlaceName(text: string): string` — isto pravilo kao `formatPlaceName` toka `map`: ako je tekst sav velikim slovima, svaka riječ (razdvojena razmakom) dobija veliko prvo slovo, ostatak malim (`toLocaleLowerCase('sr-Latn-ME')`), a rimski brojevi (`/^[IVXLC]+$/`) ostaju; inače nepromijenjen. `PODGORICA III` → `Podgorica III`, `ŽABLJAK` → `Žabljak`, `Herceg Novi` ostaje.
  - `roofTargetFromMap(selection: MapSelection, aspectDeg: number | null): RoofTarget | null` (`MapSelection` = tip `useMapStore.getState().selection`). eMapa → `polygon` = `geometry` (uvijek `Polygon`), `buildingId: null`, `emapaId` = `emapa_id`; Overture → `buildingId` = `building_id`, `polygon: null`, `emapaId: null`; nacrtan → `polygon`, `emapaId: null`. `outline` = prvi prsten geometrije u svakom slučaju; `roofCode` = `roof_code`; `areaM2`/`areaSrc` = `area_m2?.value`/`area_m2?.src` (inače `null`); `numFloors` = `num_floors?.value ?? null`; `buildingClass` = `building_class`; `parcel` kroz `formatPlaceName` (K.O. i opština); `sources` = `building.sources` (nacrtan: `{}`); `aspectDeg` = argument (`useMapStore.aspectDeg`).
  - `roofTargetFromRequest(request: Partial<AssessRequest>): RoofTarget | null` — krov iz nacrta ili `inputs` kad nema ni mape ni sesije (link na drugom uređaju): `emapa_building_id` → `emapa`, inače `building_id` → `overture`, inače `polygon` → `drawn`, inače `null`; `polygon`/`outline` iz `polygon`, `aspectDeg = aspect_deg ?? null`, ostala polja `null`, `sources: {}`
  - `resolveRoofTarget({ map, session, draft }: { map: RoofTarget | null; session: RoofTarget | null; draft: Partial<AssessRequest> }): RoofTarget | null` — koji krov Detalji obrađuju. `fromDraft = roofTargetFromRequest(draft)`; kad je `null` → `map ?? session`. Inače je osnova prvi od `map`, `session` za koji `sameRoof(x, fromDraft)`, a bez takvog `fromDraft` (nacrt ima prednost nad drugom zgradom na mapi). Strana krova: kad nacrt ima ključ `aspect_deg`, `aspectDeg = draft.aspect_deg` (i `null` briše stranu iz sesije); inače strana osnove ostaje.
  - `suggestRoofType(target: RoofTarget): RoofType | null` — samo kad nacrt nema `roof_type` (pravilo kao `roofTypeHint` toka `map`): eMapa `roofCode` `g` → `gable`; Overture `roofShape`: `flat` → `flat`, `gabled` → `gable`, `skillion` → `mono`; ostalo i nacrtan krov → `null`
  - `suggestBuildingType(target: RoofTarget): BuildingType` — SPEC §7: Overture `buildingClass === 'apartments'` ili `numFloors ≥ 3` → `apartment_building`, inače `house` (korisnik potvrđuje u formi)
  - `sameRoof(a: RoofTarget | null, b: RoofTarget | null): boolean` — isti `emapaId`, isti `buildingId`, ili isti `JSON.stringify(polygon)`
  - `type ConsumptionKind = 'kwh_year' | 'bill_monthly_eur' | 'kwh_monthly'`; `type OverrideKey = 'kwp' | 'price_per_kwp' | 'usable_factor' | 'panel_wp_per_m2'`
  - `type DetailsForm = { roofType: RoofType | null; tiltDeg: number | null; tiltTouched: boolean; consumptionKind: ConsumptionKind; consumptionText: string; monthlyTexts: string[] /* 12 */; connectionText: string; phases: 1 | 3 | null; hasDiscount: boolean; buildingType: BuildingType; overrideTexts: Record<OverrideKey, string> /* usable_factor u procentima */ }`
  - `type DetailsAction = { type: 'roofType'; value: RoofType; defaultTiltSloped: number | null } | { type: 'tilt'; value: number } | { type: 'resetTilt'; defaultTiltSloped: number | null } | { type: 'defaults'; defaultTiltSloped: number | null } | { type: 'retarget'; target: RoofTarget; roofType: RoofType | null; defaultTiltSloped: number | null } | { type: 'consumptionKind'; value: ConsumptionKind } | { type: 'consumptionText'; value: string } | { type: 'monthText'; index: number; value: string } | { type: 'connectionText'; value: string } | { type: 'phases'; value: 1 | 3 } | { type: 'discount'; value: boolean } | { type: 'buildingType'; value: BuildingType } | { type: 'overrideText'; key: OverrideKey; value: string }`
  - `detailsFormReducer(form: DetailsForm, action: DetailsAction): DetailsForm`
  - `emptyDetailsForm(target: RoofTarget | null, defaultTiltSloped: number | null): DetailsForm` — `roofType = suggestRoofType`, `phases: null`, `hasDiscount: false`, `buildingType = suggestBuildingType` (bez krova `house`), `consumptionKind: 'kwh_year'`, prazni tekstovi
  - `formFromRequest(draft: Partial<AssessRequest>, base: DetailsForm): DetailsForm` — prepisuje samo polja forme koja postoje u `draft` (`building_id`, `emapa_building_id`, `polygon`, `aspect_deg` pripadaju krovu i preskaču se); brojevi kroz `formatInputNumber`; `tilt_deg != null` → `tiltDeg = tilt_deg`, `tiltTouched = true`; `tilt_deg` `null` ili ga nema → `tiltTouched = false`, a `tiltDeg` ostaje iz `base` za kosi krov i `null` za ravan (podrazumijevani nagib server bira sam)
  - `type DetailsErrors = Partial<Record<'roofType' | 'consumption' | 'connection' | 'phases' | OverrideKey, string>>`
  - `validateDetailsForm(form: DetailsForm): DetailsErrors` (tekstovi iz `copy.ts`)
  - `toAssessRequest(form: DetailsForm, target: RoofTarget): AssessRequest` — samo za formu bez grešaka; `emapa_building_id = target.emapaId`; `tilt_deg = form.tiltTouched ? form.tiltDeg : null`; `aspect_deg = roofType === 'flat' ? null : target.aspectDeg` (M13: `null` kad korisnik nije okretao)
  - `toDraft(form: DetailsForm, target: RoofTarget | null): Partial<AssessRequest>` — samo polja koja se mogu pročitati, uz `building_id`, `emapa_building_id`, `polygon` krova; `tilt_deg` i `aspect_deg` po istom pravilu kao `toAssessRequest` (uvijek prisutni, `null` kad ih korisnik nije postavio — `setDraft` plitko spaja, pa `null` briše staru vrijednost)
  - `session.ts`: `saveDetailsSession(state: { target: RoofTarget; form: DetailsForm | null }): void`, `loadDetailsSession(): { target: RoofTarget; form: DetailsForm | null } | null` (ključ `voltis-assess`, oblik `{ v: 1, target, form }`), `rememberAssessment(result: AssessResponse): void`, `recallAssessment(id: string): AssessResponse | null` (ključ `voltis-assess-result`, samo posljednja). Svako čitanje i pisanje u `try/catch`; neispravan JSON ili drugi `v` → `null`.
  - `test-support/showcase.ts`: `showcaseTarget(): RoofTarget` (= `roofTargetFromMap` nad `@/fixtures/buildings-at.emapa.json`, `aspectDeg: null` jer korisnik nije okretao strelicu), `SHOWCASE_REQUEST: AssessRequest` (= `@/fixtures/assess.request.json` bez izmjena: eMapa zgrada 173393 sa obrisom, `tilt_deg: null`, `aspect_deg: null` jer korisnik nije dirao nagib ni strelicu; jednak zahtjevu koji forma pravi u Step 1), `SHOWCASE_RULES` (12 pravila: `fired` redom `[true, false, false, true, false, false, false, false, true, true, false, false]`, kao `recommendation.rules` primjera `pvgis-assess`; naslovi i objašnjenja R1–R4 i R10 sa ekrana `procjena-1440.png`, ostala `Pravilo Rn`), `showcaseAssessment(overrides?: DeepPartial<AssessResponse>): AssessResponse` (= `@/fixtures/assess.json` (već nosi `fetched_at: '2026-12-04T09:45:49Z'`, `stale: false`, `inputs` = `SHOWCASE_REQUEST`, `variants: []`) + `SHOWCASE_RULES`; `overrides` se spajaju rekurzivno, a nizovi se zamjenjuju; `DeepPartial<T>` je definisan u istom fajlu). Indeks parametara testovi prave samo iz `@/fixtures/parameters.json` kroz `indexParameters` (Task 4) — ručno sastavljen indeks sa izvorima koje produkcija nema nije dozvoljen (M14).

- [ ] **Step 1: Napiši testove koji padaju**

```ts
// roof-target.test.ts
import emapa from '@/fixtures/buildings-at.emapa.json';
import overture from '@/fixtures/buildings-at.overture.json';
it('takes the eMapa outline as the polygon to assess', () => {
  const t = roofTargetFromMap({ kind: 'building', building: emapa as BuildingAtResponse }, null)!;
  expect(t).toMatchObject({ source: 'emapa', buildingId: null, emapaId: 173393, roofCode: 'g', aspectDeg: null, areaM2: 159.93, areaSrc: 'emapa', buildingClass: null });
  expect(roofTargetFromMap({ kind: 'building', building: emapa as BuildingAtResponse }, 70)!.aspectDeg).toBe(70); // korisnik okrenuo strelicu
  expect(t.polygon?.type).toBe('Polygon');
  expect(t.parcel).toEqual({ parcelNo: '2090/144', cadastralMunicipality: 'Podgorica III', municipality: 'Podgorica' });
  expect(Object.keys(t.sources)).toEqual(['emapa']);
  expect(t.outline).toHaveLength(6);
});
it('formats place names written in capitals', () => {
  expect(['PODGORICA III', 'ŽABLJAK', 'BIJELO POLJE', 'Herceg Novi'].map(formatPlaceName))
    .toEqual(['Podgorica III', 'Žabljak', 'Bijelo Polje', 'Herceg Novi']);
});
it('sends the Overture id instead of a polygon', () => {
  const b = overture as BuildingAtResponse;
  const t = roofTargetFromMap({ kind: 'building', building: b }, null)!;
  expect(t).toMatchObject({ source: 'overture', buildingId: b.building_id, polygon: null, emapaId: null, aspectDeg: null,
    areaSrc: 'voltis', numFloors: b.num_floors!.value, buildingClass: b.building_class });
});
it('keeps a drawn polygon and returns null without selection', () => {
  const polygon = SHOWCASE_REQUEST.polygon!;
  expect(roofTargetFromMap({ kind: 'drawn', polygon }, 10)).toMatchObject({ source: 'drawn', polygon, buildingId: null, areaM2: null, parcel: null, sources: {} });
  expect(roofTargetFromMap(null, null)).toBeNull();
});
it('rebuilds a roof from saved inputs', () => {
  expect(roofTargetFromRequest(SHOWCASE_REQUEST)).toMatchObject({ source: 'emapa', emapaId: 173393, polygon: SHOWCASE_REQUEST.polygon, aspectDeg: null, areaM2: null });
  expect(roofTargetFromRequest({ ...SHOWCASE_REQUEST, aspect_deg: 70 })).toMatchObject({ aspectDeg: 70 });
  expect(roofTargetFromRequest({ building_id: 'ovt-1', polygon: null })).toMatchObject({ source: 'overture', buildingId: 'ovt-1', outline: null });
  expect(roofTargetFromRequest({ consumption: SHOWCASE_REQUEST.consumption })).toBeNull();
});
it('lets the roof of the draft win over another building on the map', () => {
  const other = roofTargetFromMap({ kind: 'building', building: overture as BuildingAtResponse }, 10)!;
  expect(resolveRoofTarget({ map: other, session: null, draft: SHOWCASE_REQUEST })).toMatchObject({ source: 'emapa', emapaId: 173393, aspectDeg: null });
  expect(resolveRoofTarget({ map: other, session: showcaseTarget(), draft: SHOWCASE_REQUEST })).toEqual(showcaseTarget());
  expect(resolveRoofTarget({ map: showcaseTarget(), session: null, draft: { ...SHOWCASE_REQUEST, aspect_deg: 70 } }))
    .toMatchObject({ areaM2: 159.93, aspectDeg: 70 });
  const rotated = { ...showcaseTarget(), aspectDeg: 70 };
  expect(resolveRoofTarget({ map: null, session: rotated, draft: SHOWCASE_REQUEST })).toMatchObject({ aspectDeg: null });
  expect(resolveRoofTarget({ map: null, session: rotated, draft: { roof_type: 'gable' } })).toBe(rotated);
  expect(resolveRoofTarget({ map: other, session: showcaseTarget(), draft: {} })).toBe(other);
});
it.each([['flat', 'flat'], ['gabled', 'gable'], ['skillion', 'mono'], ['hipped', null], [null, null]])(
  'suggests Overture %s → %s', (shape, type) => expect(suggestRoofType({ ...showcaseTarget(), source: 'overture', roofShape: shape })).toBe(type));
it('suggests a gable roof for eMapa code g only', () => {
  expect(suggestRoofType(showcaseTarget())).toBe('gable');
  expect(suggestRoofType({ ...showcaseTarget(), roofCode: null })).toBeNull();
  expect(suggestRoofType({ ...showcaseTarget(), source: 'drawn' })).toBeNull();
});
it('suggests an apartment building from the Overture class or 3 floors', () => {
  expect(suggestBuildingType({ ...showcaseTarget(), numFloors: 3 })).toBe('apartment_building');
  expect(suggestBuildingType({ ...showcaseTarget(), numFloors: 1, buildingClass: 'apartments' })).toBe('apartment_building');
  expect(suggestBuildingType({ ...showcaseTarget(), numFloors: 2, buildingClass: 'house' })).toBe('house');
  expect(suggestBuildingType({ ...showcaseTarget(), numFloors: null, buildingClass: null })).toBe('house');
});

// details-form.test.ts
const filled = (): DetailsForm => ({ ...emptyDetailsForm(showcaseTarget(), 30), roofType: 'gable', tiltDeg: 30,
  consumptionText: '5.000', connectionText: '11', phases: 3 });
it('builds the showcase request without the default tilt or a side the user did not set', () => {
  expect(filled().tiltDeg).toBe(30); // prikazan podrazumijevani nagib, korisnik ga nije dirao
  expect(toAssessRequest(filled(), showcaseTarget())).toEqual(SHOWCASE_REQUEST);
  expect(toDraft(filled(), showcaseTarget())).toMatchObject({ tilt_deg: null, aspect_deg: null, emapa_building_id: 173393 });
});
it('sends the tilt and the side only when the user set them', () => {
  const touched = detailsFormReducer(filled(), { type: 'tilt', value: 30 });
  const rotated = { ...showcaseTarget(), aspectDeg: 70 };
  expect(toAssessRequest(touched, rotated)).toMatchObject({ tilt_deg: 30, aspect_deg: 70 });
  expect(toDraft(touched, rotated)).toMatchObject({ tilt_deg: 30, aspect_deg: 70 });
  expect(toAssessRequest(filled(), rotated)).toMatchObject({ tilt_deg: null, aspect_deg: 70 });
});
it('does not send the map aspect or a default tilt for a flat roof', () => {
  const form = detailsFormReducer(filled(), { type: 'resetTilt', defaultTiltSloped: 30 });
  const flat = detailsFormReducer(form, { type: 'roofType', value: 'flat', defaultTiltSloped: 30 });
  const rotated = { ...showcaseTarget(), aspectDeg: 70 };
  expect(toAssessRequest(flat, rotated)).toMatchObject({ roof_type: 'flat', tilt_deg: null, aspect_deg: null });
});
it('keeps a tilt the user picked when the roof type changes', () => {
  const picked = detailsFormReducer(filled(), { type: 'tilt', value: 20 });
  expect(detailsFormReducer(picked, { type: 'roofType', value: 'flat', defaultTiltSloped: 30 }).tiltDeg).toBe(20);
  expect(detailsFormReducer(filled(), { type: 'tilt', value: 75.4 }).tiltDeg).toBe(60);
});
it('applies the default sloped tilt when parameters arrive', () => {
  const noDefault = { ...emptyDetailsForm(showcaseTarget(), null), roofType: 'gable' as const };
  expect(detailsFormReducer(noDefault, { type: 'defaults', defaultTiltSloped: 30 }).tiltDeg).toBe(30);
});
it('sends bill and monthly consumption', () => {
  const bill = { ...filled(), consumptionKind: 'bill_monthly_eur' as const, consumptionText: '45,50' };
  expect(toAssessRequest(bill, showcaseTarget()).consumption).toEqual({ kind: 'bill_monthly_eur', value: 45.5, values: null });
  const months = ['246', '273', '409', '468', '533', '569', '620', '578', '460', '374', '244', '219'];
  const monthly = { ...filled(), consumptionKind: 'kwh_monthly' as const, monthlyTexts: months };
  expect(toAssessRequest(monthly, showcaseTarget()).consumption).toEqual({ kind: 'kwh_monthly', value: null, values: months.map(Number) });
});
it('converts overrides, usable factor from percent', () => {
  const form = { ...filled(), overrideTexts: { kwp: '5', price_per_kwp: '', usable_factor: '60', panel_wp_per_m2: '200' } };
  expect(toAssessRequest(form, showcaseTarget()).overrides).toEqual({ kwp: 5, price_per_kwp: null, usable_factor: 0.6, panel_wp_per_m2: 200 });
});
it('reports every invalid field', () => {
  const errors = validateDetailsForm({ ...emptyDetailsForm(showcaseTarget(), 30), consumptionText: '0', connectionText: 'abc',
    overrideTexts: { kwp: '-1', price_per_kwp: '', usable_factor: '150', panel_wp_per_m2: '' } });
  expect(errors).toEqual({ roofType: 'Izaberi tip krova.', consumption: 'Upiši godišnju potrošnju u kWh, broj veći od 0.',
    connection: 'Upiši priključnu snagu u kW, broj veći od 0.', phases: 'Izaberi vrstu priključka.',
    kwp: 'Upiši broj veći od 0.', usable_factor: 'Upiši procenat od 1 do 100.' });
  expect(validateDetailsForm(filled())).toEqual({});
});
it('rejects a monthly entry with an empty month', () => {
  const months = Array(12).fill('300'); months[4] = '';
  expect(validateDetailsForm({ ...filled(), consumptionKind: 'kwh_monthly', monthlyTexts: months }).consumption)
    .toBe('Upiši potrošnju za svih 12 mjeseci; zbir mora biti veći od 0.');
});
it('round-trips a request through the form', () => {
  const form = formFromRequest(SHOWCASE_REQUEST, emptyDetailsForm(showcaseTarget(), 30));
  expect(form.consumptionText).toBe('5.000');
  expect(form.tiltTouched).toBe(false);
  expect(toAssessRequest(form, showcaseTarget())).toEqual(SHOWCASE_REQUEST);
  const chosen = { ...SHOWCASE_REQUEST, tilt_deg: 20, aspect_deg: 70 };
  const target = resolveRoofTarget({ map: showcaseTarget(), session: null, draft: chosen })!;
  expect(toAssessRequest(formFromRequest(chosen, emptyDetailsForm(target, 30)), target)).toEqual(chosen);
});
it('resets the roof type for another building but keeps household data', () => {
  const other = { ...showcaseTarget(), buildingId: 'x', emapaId: null, polygon: null, source: 'overture' as const, roofShape: 'flat' };
  const next = detailsFormReducer(filled(), { type: 'retarget', target: other, roofType: null, defaultTiltSloped: 30 });
  expect(next).toMatchObject({ roofType: 'flat', tiltDeg: null, tiltTouched: false, consumptionText: '5.000', connectionText: '11', phases: 3 });
  const fromMap = detailsFormReducer(filled(), { type: 'retarget', target: other, roofType: 'mono', defaultTiltSloped: 30 });
  expect(fromMap).toMatchObject({ roofType: 'mono', tiltDeg: 30, consumptionText: '5.000' });
});
it('keeps the eMapa id out of the form', () => {
  expect(formFromRequest({ emapa_building_id: 1, building_id: 'x', roof_type: 'flat' }, filled())).toEqual({ ...filled(), roofType: 'flat' });
});

// session.test.ts
it('stores and restores the details state and the last assessment', () => {
  saveDetailsSession({ target: showcaseTarget(), form: null });
  expect(loadDetailsSession()).toEqual({ target: showcaseTarget(), form: null });
  rememberAssessment(showcaseAssessment());
  expect(recallAssessment(showcaseAssessment().id)?.production.kwh_year.value).toBe(4994);
  expect(recallAssessment('other')).toBeNull();
});
it('survives blocked or corrupt storage', () => {
  sessionStorage.setItem('voltis-assess', '{nije json');
  expect(loadDetailsSession()).toBeNull();
  const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('blocked'); });
  expect(recallAssessment('x')).toBeNull();
  spy.mockRestore();
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npx vitest run resources/js/features/assess/lib`.
- [ ] **Step 3: Implementiraj potpise iz Interfaces.** Pravila reducer-a: `roofType` — `flat` → `tiltDeg = tiltTouched ? tiltDeg : null`, `mono`/`gable` → `tiltDeg = tiltTouched ? tiltDeg : defaultTiltSloped`; `tilt` — `Math.round`, ograniči na 0–60, `tiltTouched = true`; `resetTilt` — `tiltTouched = false`, nagib kao za trenutni tip; `defaults` — postavi nagib samo kad je tip kosi, `!tiltTouched` i `tiltDeg === null`; `retarget` — `roofType = action.roofType ?? suggestRoofType(target)` (`roofType` je `roof_type` iz nacrta mape), nagib kao poslije `resetTilt`, `buildingType = suggestBuildingType(target)`, ostala polja ostaju. `toAssessRequest` i `toDraft`: `tilt_deg = tiltTouched ? tiltDeg : null` (M13: prikazan podrazumijevani nagib se ne šalje), `aspect_deg = roofType === 'flat' ? null : target.aspectDeg`, `emapa_building_id = target.emapaId`, `building_id = target.buildingId`, `polygon = target.polygon`. Validacija nadjačavanja: `kwp`, `price_per_kwp`, `panel_wp_per_m2` prazno ili > 0; `usable_factor` prazno ili 1–100.
- [ ] **Step 4: Pokreni — PASS**.
- [ ] **Step 5: Commit** — `git add resources/js/features/assess && git commit -m "feat(assess-ui): roof target, details form model and session storage"`

---

### Task 4: Podaci — parametri, slanje procjene i učitavanje rezultata

**Files:**
- Create: `resources/js/features/assess/lib/parameters.ts`, `resources/js/features/assess/lib/sources.ts`, `resources/js/features/assess/lib/submit.ts`, `resources/js/features/assess/lib/assessment.ts`
- Test: `resources/js/features/assess/lib/parameters.test.ts`, `sources.test.ts`, `submit.test.ts`, `assessment.test.ts`

**Interfaces:**
- Consumes: `apiGet`, `apiPost`, `ApiError` (`@/lib/api`); `useAssessmentStore`; `RoofTarget`, `rememberAssessment`, `recallAssessment`, `copy` (Task 3); Wayfinder `api.parameters`, `api.assess`, `api.assessments.show`.
- Produces:
  - `type ParameterIndex = { sources: Record<string, SourceInfo>; values: Record<string, number | null> }`
  - `indexParameters(response: ParametersResponse): ParameterIndex` — za svaki `response.parameters[i]`: `sources['param:<key>'] = item.source`, `values[key] = item.value`
  - `useParameters(): { index: ParameterIndex; status: 'loading' | 'ready' | 'failed' }` — jedan `apiGet` po učitavanju stranice (promise keširan na nivou modula, `resetParametersCache()` za testove); greška → prazan indeks i `failed`
  - `TARIFF_KEYS = ['energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt', 'network_losses_fee_vt', 'network_losses_fee_nt', 'oie_fee', 'oie_free_kwh_month', 'vat_rate', 'consumption_nt_share'] as const` — ključevi koje `ConsumptionConverter` čita za račun u € (plan `economics`, Task 5 Step 3: `PRICE_KEYS` + `oie_free_kwh_month`, `vat_rate`, `consumption_nt_share`)
  - `tariffsPending(index: ParameterIndex, connectionKw: number | null): boolean` — `true` kad bilo koji ključ iz `TARIFF_KEYS` nema vrijednost (`null` ili ga nema), ili kad nema vrijednosti fiksna naknada stepena: među ključevima `/^fixed_fee_monthly_le_(\d+)(?:_(\d+))?kw$/` (`34_5` = 34,5) uzmi najmanju granicu ≥ `connectionKw` — nema je ili je `null` → `true`; dok `connectionKw` nije upisan, svi takvi ključevi moraju imati vrijednost (i bar jedan postoji). Isto pravilo kao konverter, pa forma ne nudi račun koji server odbija sa 422 T1.
  - `sources.ts`: `USER_SOURCE: SourceInfo` (`label` = `copy.sources.user`, `url: null`, `date: null`, `needs_source: false`; isti tekst kao `USER_SOURCE` toka `map`), `roofSources(target: RoofTarget, index: ParameterIndex): Record<string, SourceInfo>` = `{ user: USER_SOURCE, ...index.sources, ...target.sources }` (izvor iz odgovora API-ja pregazi opis iz pregledača). Pregledač ne dodaje opis `voltis`: Detalji ne prikazuju stranu krova koju korisnik nije postavio, a površina Overture zgrade nosi `voltis` iz odgovora `/api/buildings/at`.
  - `class AssessFailure extends Error { constructor(public kind: 'invalid' | 'throttled' | 'unavailable' | 'failed', message: string, public fieldErrors: Record<string, string> = {}) }` — `fieldErrors` = prva poruka po ključu iz `ApiError.errors`
  - `submitAssessment(request: AssessRequest): Promise<AssessResponse>` — `apiPost`; uspjeh → `useAssessmentStore.getState().setResult(result)` i `rememberAssessment(result)`; `ApiError` 422 → `invalid` sa porukom servera i `fieldErrors`, 429 → `throttled`, 503 → `unavailable`, ostalo i greška mreže → `failed`
  - `loadAssessment(id: string): Promise<AssessResponse | null>` — redom: `useAssessmentStore.result` sa istim `id`, `recallAssessment(id)`, `apiGet` na `api.assessments.show`; 404 → `null`; ostale greške → `AssessFailure('failed')`. Rezultat iz API-ja ide u store i sesiju.
  - `useAssessment(id: string): { status: 'loading' | 'ready' | 'not_found' | 'error'; assessment: AssessResponse | null; retry: () => void }`

- [ ] **Step 1: Napiši testove koji padaju** (`vi.mock('@/lib/api', async (orig) => ({ ...(await orig()), apiGet: vi.fn(), apiPost: vi.fn() }))`; prije svakog testa `useAssessmentStore.getState().reset()`, `sessionStorage.clear()`, `resetParametersCache()`)

```ts
// parameters.test.ts
import parameters from '@/fixtures/parameters.json';
it('indexes parameter sources and values', () => {
  const index = indexParameters(parameters as ParametersResponse);
  expect(index.sources['param:price_per_kwp'].needs_source).toBe(false); // seed P1
  expect(index.sources['param:assumed_building_height'].needs_source).toBe(true); // jedini takav ključ
  expect(index.values.default_tilt_sloped).toBe(30);
  expect(index.values.usable_factor).toBe(0.7);
  expect(index.values.nepostoji).toBeUndefined();
});
it('fetches parameters once and survives a failure', async () => {
  vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(500, 'x'));
  const { result } = renderHook(() => useParameters());
  await waitFor(() => expect(result.current.status).toBe('failed'));
  expect(result.current.index).toEqual({ sources: {}, values: {} });
  renderHook(() => useParameters());
  expect(apiGet).toHaveBeenCalledTimes(1);
});
it('waits for every tariff the bill converter needs', () => {
  expect(tariffsPending(indexParameters(parameters as ParametersResponse), 11)).toBe(false); // seed P1: sve tarife imaju vrijednost
  const fees = { fixed_fee_monthly_le_8kw: 2, fixed_fee_monthly_le_16kw: 3, fixed_fee_monthly_le_34_5kw: 4 };
  const confirmed: ParameterIndex = { sources: {}, values: { ...Object.fromEntries(TARIFF_KEYS.map((k) => [k, 0.1])), ...fees } };
  const without = (key: string): ParameterIndex => ({ sources: {}, values: { ...confirmed.values, [key]: null } });
  expect(tariffsPending(confirmed, 11)).toBe(false);
  expect(tariffsPending(without('vat_rate'), 11)).toBe(true);
  expect(tariffsPending(without('network_losses_fee_nt'), 11)).toBe(true);
  expect(tariffsPending(without('consumption_nt_share'), 11)).toBe(true);
  expect(tariffsPending(without('fixed_fee_monthly_le_16kw'), 11)).toBe(true);
  expect(tariffsPending(without('fixed_fee_monthly_le_16kw'), 6)).toBe(false);
  expect(tariffsPending(confirmed, 34.5)).toBe(false);
  expect(tariffsPending(confirmed, 40)).toBe(true); // nema stepena — konverter vraća null
  expect(tariffsPending(without('fixed_fee_monthly_le_8kw'), null)).toBe(true);
});

// sources.test.ts
it('describes roof numbers with the real building sources', () => {
  const index = indexParameters(parameters as ParametersResponse);
  const all = roofSources(showcaseTarget(), index);
  expect(all.emapa).toEqual((emapa as BuildingAtResponse).sources.emapa);
  expect(all['param:panel_wp_per_m2']).toEqual(index.sources['param:panel_wp_per_m2']);
  expect(all.user).toBe(USER_SOURCE);
  expect(all.voltis).toBeUndefined(); // eMapa odgovor ga nema, pregledač ga ne izmišlja
  const fromApi = (overture as BuildingAtResponse).sources.voltis;
  expect(roofSources(roofTargetFromMap({ kind: 'building', building: overture as BuildingAtResponse }, null)!, index).voltis).toEqual(fromApi);
});

// submit.test.ts
it('stores a successful assessment', async () => {
  vi.mocked(apiPost).mockResolvedValue(showcaseAssessment());
  const result = await submitAssessment(SHOWCASE_REQUEST);
  expect(apiPost).toHaveBeenCalledWith('/api/assess', SHOWCASE_REQUEST);
  expect(useAssessmentStore.getState().result?.id).toBe(result.id);
  expect(recallAssessment(result.id)).not.toBeNull();
});
it.each([[422, 'invalid'], [429, 'throttled'], [503, 'unavailable'], [500, 'failed']])(
  'maps HTTP %s to %s', async (status, kind) => {
    vi.mocked(apiPost).mockRejectedValue(new ApiError(status, 'Polje je obavezno.'));
    await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({ kind });
  });
it('keeps the server message for invalid input and maps network errors', async () => {
  vi.mocked(apiPost).mockRejectedValueOnce(new ApiError(422, 'Polje connection kw je obavezno.'));
  await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({ kind: 'invalid', message: 'Polje connection kw je obavezno.' });
  vi.mocked(apiPost).mockRejectedValueOnce(new TypeError('Failed to fetch'));
  await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({ kind: 'failed' });
});
it('keeps the field of a 422', async () => {
  const tooSmall = 'Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.';
  vi.mocked(apiPost).mockRejectedValueOnce(new ApiError(422, tooSmall, { 'consumption.value': [tooSmall, 'druga'] }));
  await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({ kind: 'invalid', fieldErrors: { 'consumption.value': tooSmall } });
});

// assessment.test.ts
it('loads from memory, then session, then the API', async () => {
  const a = showcaseAssessment();
  useAssessmentStore.getState().setResult(a);
  expect(await loadAssessment(a.id)).toBe(a);
  useAssessmentStore.getState().reset(); rememberAssessment(a);
  expect((await loadAssessment(a.id))?.id).toBe(a.id);
  sessionStorage.clear(); vi.mocked(apiGet).mockResolvedValue(a);
  expect((await loadAssessment(a.id))?.id).toBe(a.id);
  expect(apiGet).toHaveBeenCalledWith(`/api/assessments/${a.id}`);
});
it('returns not_found for an unknown id and error for a failing API', async () => {
  vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(404, 'Not Found'));
  const { result } = renderHook(() => useAssessment('8f0c7c1e-0000-4000-8000-000000000000'));
  await waitFor(() => expect(result.current.status).toBe('not_found'));
  vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(500, 'x'));
  const failing = renderHook(() => useAssessment('8f0c7c1e-0000-4000-8000-000000000001'));
  await waitFor(() => expect(failing.result.current.status).toBe('error'));
});
```

Putanje u očekivanjima su ono što vrati Wayfinder `.url()`; ako se razlikuju, test koristi isti `.url()` poziv.

- [ ] **Step 2: Pokreni — FAIL** — `npx vitest run resources/js/features/assess/lib`.
- [ ] **Step 3: Implementiraj potpise iz Interfaces.** `useAssessment`: `useEffect` na `id` sa zastavicom otkazivanja; `retry` ponovo pokreće učitavanje.
- [ ] **Step 4: Pokreni — PASS**.
- [ ] **Step 5: Commit** — `git add resources/js/features/assess/lib && git commit -m "feat(assess-ui): parameters index, tariff check, roof sources, assessment submit and loading"`

---

### Task 5: Sekcije forme Detalji krova

**Files:**
- Create: `resources/js/features/assess/components/{assess-stepper,assess-alert,source-mark}.tsx`
- Create: `resources/js/features/assess/components/details/{roof-type-picker,tilt-picker,consumption-field,connection-fields,household-fields,advanced-fields,roof-summary,roof-outline}.tsx`
- Test: `resources/js/features/assess/components/details/details-sections.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`aspectLabel`, `arrowVector`, `outlinePath`, `formatInputNumber`), Task 3 (`RoofTarget`, `DetailsForm`, `DetailsErrors`, `copy`), Task 4 (`ParameterIndex`, `indexParameters`, `roofSources`); `SourceBadge`, `ui/toggle-group`, `ui/slider`, `ui/button`; Wayfinder `map`.
- Produces (props):
  - `AssessStepper({ current }: { current: 2 | 3 })` — `Krov` je `Link` na `map.url()`; završeni koraci sa kvačicom; telefon prikazuje samo naziv trenutnog koraka
  - `AssessAlert({ tone, title, children, action }: { tone: 'error' | 'warning'; title: string; children: ReactNode; action?: { label: string; onClick: () => void } })` — `role="alert"` za `error`, `role="status"` za `warning`; boje `destructive-soft`/`warning-soft`
  - `SourceMark({ src, sources, pending }: { src: string | null; sources: Record<string, SourceInfo>; pending?: boolean })` — `<span data-source={src}>` sa `SourceBadge` samo kad `src` nije `null` i `sources[src]` postoji (inače ništa); `pending` daje `needs_source: true`
  - `RoofTypePicker({ value, onChange, error }: { value: RoofType | null; onChange(v: RoofType): void; error?: string })`
  - `TiltPicker({ roofType, value, touched, onChange, onReset }: { roofType: RoofType | null; value: number | null; touched: boolean; onChange(v: number): void; onReset(): void })`
  - `ConsumptionField({ kind, text, monthlyTexts, error, tariffsPending, onKind, onText, onMonth }: …)` — `tariffsPending` prikazuje napomenu `consumption.billPending` u režimu računa; u režimu računa uz napomenu ili `error` stoji dugme `Unesi u kWh` → `onKind('kwh_year')`, a poslije tog klika polje `Godišnja potrošnja` dobija fokus kad se prikaže
  - `ConnectionFields({ connectionText, phases, errors, onConnection, onPhases }: …)`
  - `HouseholdFields({ hasDiscount, buildingType, sources, onDiscount, onBuildingType }: …)` — „nepotvrđeno" uz popust preko `SourceMark src="param:discount_rate_a"`
  - `AdvancedFields({ texts, errors, index, onChange }: { texts: Record<OverrideKey, string>; errors: DetailsErrors; index: ParameterIndex; onChange(key: OverrideKey, value: string): void })`
  - `RoofSummary({ target, roofType, index }: { target: RoofTarget; roofType: RoofType | null; index: ParameterIndex })` i `RoofOutline({ outline, aspectDeg }: { outline: [number, number][] | null; aspectDeg: number | null })`

Izgled po `detalji-krova-1440.png` / `-390.png`; kretanje po `MOTION.md` §3.3 (kartice: okvir i pozadina 150 ms, kvačica `scale 0,6 → 1`; klizač bez brojača).
- Tip krova i nagib su radio grupe od nativnih `<input type="radio">` u karticama (sličica kao inline SVG, naziv, opis); izabrana kartica `bg-sun-100`, okvir `ink-950`, kvačica.
- Nagib: kartice 10/20/30/40 + klizač (`ui/slider`, 0–60, korak 1, oznake 0°/15°/30°/45°/60°, `aria-label` = `tilt.slider`); vrijednost desno (`30°`, ili `tilt.flatAuto` / `tilt.slopedDefault` kad je `value === null`). Za ravan krov naslov i pomoć iz `tilt.flat*`, a kad je `touched` stoji dugme `Vrati na najbolji`.
- Segmenti (potrošnja, faze, popust) su `ui/toggle-group` `type="single"`; prazna vrijednost iz Radix-a se ignoriše.
- Unos broja: `<input inputMode="decimal">` sa jedinicom desno (`font-mono`), tekst se ne preformatira dok korisnik kuca. 12 mjeseci: mreža 4 × 3 (telefon 3 × 4), oznake `jan` … `dec`.
- Vrsta objekta je nativni `<select>` stilizovan kao u dizajnu.
- Napredno je zatvoreno dok se ne klikne; placeholder cijene je `formatInputNumber(index.values.price_per_kwp)`.
- `RoofSummary`: kartica sa `RoofOutline` gore (SVG 120 × 120 na desktopu, obris `fill-sun-200 stroke-sun-600`, strelica u pravcu `arrowVector` samo kad je `aspectDeg` poznat, `aria-label` `Krov gleda na {strana}`, inače obris bez strelice i `aria-label` `Obris krova`; bez obrisa samo strelica), redovi `Površina krova` (`formatNumber(area, 2)` m² + `SourceMark src={target.areaSrc}` — stvarni `src` iz `/api/buildings/at`: `emapa` ili `voltis`; `null` → `računa se u procjeni`), `Najveća snaga krova` (uvijek `—` + `SourceMark src="param:panel_wp_per_m2"`), `Strana krova` (ravan → `jug · paneli na nosačima`; korisnik postavio stranu na mapi (`aspectDeg` nije `null`) → `{strana} · {°}°` + `SourceMark src="user"`; inače `računa se u procjeni` — stranu tada računa server, a frontend je ne izračunava) i link `Promijeni na mapi` (`map.url()`). Svaki `SourceMark` dobija `sources = roofSources(target, index)` (M14). Isječak 3D mape iz dizajna se ne pravi: mapa pripada toku `map`.

- [ ] **Step 1: Napiši testove koji padaju** (render svake komponente sa `vi.fn()` povratnim pozivima; `const index = indexParameters(parameters as ParametersResponse)` iz `@/fixtures/parameters.json`)

```tsx
it('picks a roof type as a radio group', () => {
  const onChange = vi.fn();
  render(<RoofTypePicker value={null} onChange={onChange} error="Izaberi tip krova." />);
  fireEvent.click(screen.getByRole('radio', { name: /Dvovodni/ }));
  expect(onChange).toHaveBeenCalledWith('gable');
  expect(screen.getByText('Izaberi tip krova.')).toBeInTheDocument();
});
it('offers four tilt cards and the PVGIS default for flat roofs', () => {
  const onChange = vi.fn(), onReset = vi.fn();
  const { rerender } = render(<TiltPicker roofType="gable" value={30} touched={false} onChange={onChange} onReset={onReset} />);
  expect(screen.getAllByRole('radio')).toHaveLength(4);
  fireEvent.click(screen.getByRole('radio', { name: /20°/ }));
  expect(onChange).toHaveBeenCalledWith(20);
  rerender(<TiltPicker roofType="flat" value={null} touched={false} onChange={onChange} onReset={onReset} />);
  expect(screen.getByText('najbolji (PVGIS)')).toBeInTheDocument();
  rerender(<TiltPicker roofType="flat" value={20} touched onChange={onChange} onReset={onReset} />);
  fireEvent.click(screen.getByRole('button', { name: 'Vrati na najbolji' }));
  expect(onReset).toHaveBeenCalled();
});
it('shows twelve month inputs and the pending tariff note', () => {
  const props = { text: '', monthlyTexts: Array(12).fill(''), onKind: vi.fn(), onText: vi.fn(), onMonth: vi.fn() };
  const { rerender } = render(<ConsumptionField kind="kwh_monthly" tariffsPending={false} {...props} />);
  expect(screen.getByLabelText('jul')).toBeInTheDocument();
  expect(screen.getAllByRole('textbox')).toHaveLength(12);
  rerender(<ConsumptionField kind="bill_monthly_eur" tariffsPending {...props} />);
  expect(screen.getByText(/tarife čekaju potvrdu/)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Unesi u kWh' }));
  expect(props.onKind).toHaveBeenCalledWith('kwh_year');
  rerender(<ConsumptionField kind="kwh_year" tariffsPending {...props} />);
  expect(screen.getByLabelText('Godišnja potrošnja')).toHaveFocus();
});
it('opens advanced overrides with the parameter price as placeholder', () => {
  render(<AdvancedFields texts={{ kwp: '', price_per_kwp: '', usable_factor: '', panel_wp_per_m2: '' }} errors={{}} index={index} onChange={vi.fn()} />);
  expect(screen.queryByLabelText(/Cijena po kWp/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Napredno/ }));
  expect(screen.getByLabelText(/Cijena po kWp/)).toHaveAttribute('placeholder', '1.300');
});
it('summarises the showcase roof without inventing the max power', () => {
  const { rerender } = render(<RoofSummary target={showcaseTarget()} roofType="gable" index={index} />);
  expect(screen.getByText('159,93')).toBeInTheDocument();
  expect(screen.getByText('—')).toBeInTheDocument(); // najveću snagu računa server u procjeni
  expect(screen.queryByText('nepotvrđeno')).toBeNull(); // seed P1: panel_wp_per_m2 ima izvor
  expect(screen.getByText('računa se u procjeni')).toBeInTheDocument(); // strana koju korisnik nije postavio
  expect(screen.getByRole('img', { name: 'Obris krova' })).toBeInTheDocument();
  rerender(<RoofSummary target={{ ...showcaseTarget(), aspectDeg: 54 }} roofType="gable" index={index} />);
  expect(screen.getByText('jugozapad · 54°')).toBeInTheDocument();
  expect(screen.getByRole('img', { name: 'Krov gleda na jugozapad' })).toBeInTheDocument();
});
it('marks roof numbers with the sources production really has', () => {
  const { container, rerender } = render(<RoofSummary target={showcaseTarget()} roofType="gable" index={index} />);
  const marks = () => [...container.querySelectorAll('[data-source]')].map((e) => e.getAttribute('data-source'));
  expect(marks()).toEqual(['emapa', 'param:panel_wp_per_m2']); // površina, najveća snaga; strana nije postavljena
  rerender(<RoofSummary target={{ ...showcaseTarget(), aspectDeg: 70 }} roofType="gable" index={index} />);
  expect(marks()).toEqual(['emapa', 'param:panel_wp_per_m2', 'user']);
  rerender(<RoofSummary target={{ ...showcaseTarget(), sources: {} }} roofType="gable" index={index} />);
  expect(marks()).not.toContain('emapa'); // izvor koji odgovor nema se ne izmišlja
});
it('marks unknown area and flat orientation', () => {
  render(<RoofSummary target={{ ...showcaseTarget(), areaM2: null, areaSrc: null, aspectDeg: 70 }} roofType="flat" index={index} />);
  expect(screen.getByText('računa se u procjeni')).toBeInTheDocument();
  expect(screen.getByText('jug · paneli na nosačima')).toBeInTheDocument();
});
```

`AssessStepper` i `RoofSummary` koriste `Link`; u testu `vi.mock('@inertiajs/react', async (orig) => ({ ...(await orig()), Link: ({ href, children, ...p }: any) => <a href={href} {...p}>{children}</a> }))`.

- [ ] **Step 2: Pokreni — FAIL** — `npx vitest run resources/js/features/assess/components`.
- [ ] **Step 3: Implementiraj komponente sa props-ovima iz Interfaces.**
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check` prolazi.
- [ ] **Step 5: Commit** — `git add resources/js/features/assess && git commit -m "feat(assess-ui): roof details form sections and roof summary"`

---

### Task 6: Stranica `/procjena` — tok od krova do procjene

**Files:**
- Modify: `resources/js/pages/assess/details.tsx` (ljuštura Faze A; zadrži njen način dobijanja layout-a)
- Create: `resources/js/features/assess/components/details/calculating-view.tsx`, `resources/js/features/assess/lib/use-calculating-steps.ts`
- Test: `resources/js/pages/assess/details.test.tsx`

**Interfaces:**
- Consumes: Task 3 (`roofTargetFromMap`, `resolveRoofTarget`, `suggestRoofType`, `sameRoof`, `emptyDetailsForm`, `formFromRequest`, `detailsFormReducer`, `validateDetailsForm`, `toAssessRequest`, `toDraft`, sesija), Task 4 (`useParameters`, `tariffsPending`, `submitAssessment`, `AssessFailure`), Task 5 (sve sekcije, `AssessStepper`, `AssessAlert`); `useMapStore`, `useAssessmentStore`; `router` i `Head` iz `@inertiajs/react`; Wayfinder `assess.result`, `map`.
- Produces:
  - `type StepState = 'done' | 'active' | 'pending'`
  - `useCalculatingSteps(active: boolean, finished: boolean): StepState[]` — 4 koraka; dok je `active`, svakih 800 ms sljedeći korak postaje aktivan, ali najdalje treći; posljednji se završava tek kad je `finished`. (`/api/assess` je jedan zahtjev, pa napredak prije odgovora prati vrijeme, a ne odgovore.)
  - `CalculatingView({ subtitle, steps }: { subtitle: string; steps: StepState[] })` — izgled `stanje-ucitavanje-*`: naslov `Računam procjenu…`, lista koraka (`aria-live="polite"`; ikone kvačica / spiner `sun-500` / isprekidan krug), skeleti hero kartice, 5 pločica i grafikona (pulsiranje `opacity 1 ↔ 0,55`, 1,2 s, samo `motion-safe`), napomena `Obično traje manje od 5 s.`
  - stranica `assess/details` (default export)

Ponašanje stranice:
1. Krov (jednom, pri montiranju): `resolveRoofTarget({ map: roofTargetFromMap(selection, aspectDeg), session: loadDetailsSession()?.target ?? null, draft })`. Krov iz nacrta ima prednost nad drugom zgradom na mapi (povratak sa „Izmijeni podatke" starije procjene ostaje na njenom krovu), a korisnikova strana krova dolazi iz `draft.aspect_deg`. Nema krova → kartica `empty` sa dugmetom `Otvori mapu` (`map.url()`).
2. Forma: `useReducer(detailsFormReducer, …)`; početno stanje: sačuvana forma iz sesije za isti krov (`sameRoof`) ili bez sesije `emptyDetailsForm(target, …)`, pa preko nje `formFromRequest(draft, …)` — `roof_type` koji je mapa upisala u nacrt ima prednost nad `suggestRoofType`. Sačuvana forma za drugi krov → `retarget` sa `roofType: draft.roof_type ?? null` (podaci domaćinstva ostaju, ostala polja nacrta se ne primjenjuju). Kad stignu parametri, `defaults` sa `index.values.default_tilt_sloped`.
3. Svaka promjena: `setDraft(toDraft(form, target))` i `saveDetailsSession({ target, form })`.
4. „Izračunaj procjenu": `validateDetailsForm`; ima grešaka → poruke ispod polja i fokus na prvo neispravno polje, bez zahtjeva. Inače `submitAssessment(toAssessRequest(form, target))`; dugme je onemogućeno dok zahtjev traje (dupli klik = jedan zahtjev); umjesto forme `CalculatingView`. Uspjeh → svi koraci završeni, pa `router.visit(assess.result.url(result.id))`. Greška → forma se vraća sa istim vrijednostima i `AssessAlert tone="error"` iznad forme sa tekstom iz `failure.<kind>` i dugmetom `Pokušaj ponovo` (isti zahtjev). Izuzetak je 422 sa `fieldErrors['consumption.value']` (račun bez potvrđenih tarifa, premala potrošnja, nula): poruka servera doslovno ide kao greška polja potrošnje (`errors.consumption`), fokus na to polje, bez gornje poruke; u režimu računa uz nju stoji `Unesi u kWh`. Greška servera nestaje pri prvoj izmjeni potrošnje (vrsta, iznos ili mjesec). Ostali 422 idu u gornju poruku `failure.invalid` sa porukom servera.
5. `ConsumptionField.tariffsPending = tariffsPending(index, parseLocaleNumber(form.connectionText))` — sve tarife koje traži konverter računa, uključujući fiksnu naknadu za upisanu priključnu snagu (Task 4).
6. Podnaslov stranice po `details.subtitle`; `CalculatingView` dobija `Parcela {broj}, {opština}` ili isti podnaslov. `<Head title="Detalji krova" />`.
7. Raspored: desktop dvije kolone (forma 708 px; desno ljepljiva kolona 380 px: `RoofSummary`, dugme `Izračunaj procjenu` `bg-sun-500` puna širina, napomena); telefon jedna kolona, `RoofSummary` i dugme ispod forme (`detalji-krova-390.png`).

- [ ] **Step 1: Napiši testove koji padaju** (`vi.mock('@/lib/api', …)`, `vi.mock('@inertiajs/react', async (orig) => ({ ...(await orig()), router: { visit: vi.fn() }, Head: () => null, Link: … }))`; `beforeEach`: `sessionStorage.clear()`, `useMapStore.getState().clear()`, `useAssessmentStore.getState().reset()`, `resetParametersCache()`, `apiGet` za parametre vraća `parameters.json`)

```tsx
const selectShowcase = (aspect: number | null = null) => { useMapStore.getState().select(emapa as BuildingAtResponse); useMapStore.getState().setAspect(aspect); }; // kao mapa: poslije select je strana null dok je korisnik ne okrene
const fillShowcase = () => {
  fireEvent.click(screen.getByRole('radio', { name: /Dvovodni/ }));
  fireEvent.change(screen.getByLabelText('Godišnja potrošnja'), { target: { value: '5.000' } });
  fireEvent.change(screen.getByLabelText('Priključna snaga'), { target: { value: '11' } });
  fireEvent.click(screen.getByRole('radio', { name: 'Trofazni' }));
};
it('asks for a roof first', () => {
  render(<Details />);
  expect(screen.getByText('Prvo izaberi krov')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Otvori mapu' })).toHaveAttribute('href', map.url());
});
it('submits the showcase request once and opens the result', async () => {
  selectShowcase();
  let resolve!: (a: AssessResponse) => void;
  vi.mocked(apiPost).mockReturnValue(new Promise((r) => { resolve = r; }));
  render(<Details />);
  fillShowcase();
  await waitFor(() => expect(screen.getByRole('radio', { name: /30°/ })).toBeChecked());
  fireEvent.click(screen.getByRole('button', { name: /Izračunaj procjenu/ }));
  fireEvent.click(screen.getByRole('button', { name: /Izračunaj procjenu/ }));
  expect(screen.getByText('Računam procjenu…')).toBeInTheDocument();
  expect(apiPost).toHaveBeenCalledTimes(1);
  expect(apiPost).toHaveBeenCalledWith(api.assess.url(), SHOWCASE_REQUEST); // tilt_deg i aspect_deg null: korisnik ih nije dirao
  resolve(showcaseAssessment());
  await waitFor(() => expect(router.visit).toHaveBeenCalledWith(assess.result.url(showcaseAssessment().id)));
});
it('sends a tilt the user picked and a side the user turned on the map', () => {
  selectShowcase(70);
  useAssessmentStore.getState().setDraft({ building_id: null, emapa_building_id: 173393, polygon: SHOWCASE_REQUEST.polygon, roof_type: 'gable', aspect_deg: 70 });
  vi.mocked(apiPost).mockReturnValue(new Promise(() => {}));
  render(<Details />);
  expect(screen.getByText('jugozapad · 70°')).toBeInTheDocument();
  fillShowcase();
  fireEvent.click(screen.getByRole('radio', { name: /20°/ }));
  fireEvent.click(screen.getByRole('button', { name: /Izračunaj procjenu/ }));
  expect(apiPost).toHaveBeenCalledWith(api.assess.url(), { ...SHOWCASE_REQUEST, tilt_deg: 20, aspect_deg: 70 });
});
it('edits an older assessment on its own roof, not on the building now chosen on the map', () => {
  useMapStore.getState().select(overture as BuildingAtResponse); useMapStore.getState().setAspect(10);
  useAssessmentStore.getState().setDraft(SHOWCASE_REQUEST); // „Izmijeni podatke" upisuje result.inputs
  vi.mocked(apiPost).mockReturnValue(new Promise(() => {}));
  render(<Details />);
  expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue('5.000');
  fireEvent.click(screen.getByRole('button', { name: /Izračunaj procjenu/ }));
  expect(apiPost).toHaveBeenCalledWith(api.assess.url(), SHOWCASE_REQUEST);
});
it('blocks submit with field errors and focuses the first one', () => {
  useMapStore.getState().finishDrawing(SHOWCASE_REQUEST.polygon!);
  render(<Details />);
  fireEvent.click(screen.getByRole('button', { name: /Izračunaj procjenu/ }));
  expect(screen.getByText('Izaberi tip krova.')).toBeInTheDocument();
  expect(document.activeElement).toBe(screen.getAllByRole('radio', { name: /Ravan|Jednovodni|Dvovodni/ })[0]);
  expect(apiPost).not.toHaveBeenCalled();
});
it('keeps the input and explains a PVGIS outage', async () => {
  selectShowcase();
  vi.mocked(apiPost).mockRejectedValueOnce(new ApiError(503, 'x')).mockResolvedValueOnce(showcaseAssessment());
  render(<Details />);
  fillShowcase();
  fireEvent.click(screen.getByRole('button', { name: /Izračunaj procjenu/ }));
  expect(await screen.findByText('Procjena trenutno nije moguća')).toBeInTheDocument();
  expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue('5.000');
  fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));
  await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2));
});
it('restores the roof and form after a reload', () => {
  saveDetailsSession({ target: showcaseTarget(), form: { ...emptyDetailsForm(showcaseTarget(), 30), roofType: 'gable', consumptionText: '5.000' } });
  render(<Details />);
  expect(screen.getByRole('radio', { name: /Dvovodni/ })).toBeChecked();
  expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue('5.000');
});
it('takes the roof type the map chose, also for another building', () => {
  saveDetailsSession({ target: showcaseTarget(), form: { ...emptyDetailsForm(showcaseTarget(), 30), roofType: 'gable', consumptionText: '5.000' } });
  useMapStore.getState().select(overture as BuildingAtResponse); useMapStore.getState().setAspect(10);
  useAssessmentStore.getState().setDraft({ building_id: (overture as BuildingAtResponse).building_id, emapa_building_id: null, polygon: null, roof_type: 'mono', aspect_deg: 10 });
  const { unmount } = render(<Details />);
  expect(screen.getByRole('radio', { name: /Jednovodni/ })).toBeChecked();
  expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue('5.000');
  unmount(); sessionStorage.clear(); useAssessmentStore.getState().reset();
  selectShowcase();
  useAssessmentStore.getState().setDraft({ building_id: null, emapa_building_id: 173393, polygon: SHOWCASE_REQUEST.polygon, roof_type: 'flat', aspect_deg: null });
  render(<Details />);
  expect(screen.getByRole('radio', { name: /Ravan/ })).toBeChecked();
});
it('shows a 422 on consumption at the field and offers kWh', async () => {
  const t1 = 'Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh.'; // T1 iz pvgis-assess / dizajn spec §6.3 (odluka N21)
  selectShowcase();
  vi.mocked(apiPost).mockRejectedValueOnce(new ApiError(422, t1, { 'consumption.value': [t1] }));
  render(<Details />);
  fillShowcase();
  fireEvent.click(screen.getByRole('radio', { name: /Mjesečni račun/ }));
  fireEvent.change(screen.getByLabelText('Prosječan mjesečni račun'), { target: { value: '50' } });
  fireEvent.click(screen.getByRole('button', { name: /Izračunaj procjenu/ }));
  expect(await screen.findByText(t1)).toBeInTheDocument();
  expect(screen.queryByText('Provjeri unesene podatke')).toBeNull();
  expect(apiPost).toHaveBeenCalledWith(api.assess.url(), expect.objectContaining({ consumption: { kind: 'bill_monthly_eur', value: 50, values: null } }));
  fireEvent.click(screen.getByRole('button', { name: 'Unesi u kWh' }));
  expect(screen.getByLabelText('Godišnja potrošnja')).toHaveFocus();
  expect(screen.queryByText(t1)).toBeNull();
});
it('mirrors the form into the assessment draft', () => {
  selectShowcase();
  render(<Details />);
  fireEvent.change(screen.getByLabelText('Godišnja potrošnja'), { target: { value: '5.000' } });
  expect(useAssessmentStore.getState().draft).toMatchObject({ consumption: { kind: 'kwh_year', value: 5000, values: null }, tilt_deg: null, aspect_deg: null });
});
it('advances the calculating steps over time', () => {
  vi.useFakeTimers();
  const { result, rerender } = renderHook(({ a, f }) => useCalculatingSteps(a, f), { initialProps: { a: true, f: false } });
  act(() => vi.advanceTimersByTime(5000));
  expect(result.current).toEqual(['done', 'done', 'active', 'pending']);
  rerender({ a: true, f: true });
  expect(result.current).toEqual(['done', 'done', 'done', 'done']);
  vi.useRealTimers();
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npx vitest run resources/js/pages/assess/details.test.tsx`.
- [ ] **Step 3: Implementiraj stranicu, `CalculatingView` i `useCalculatingSteps` po opisu iznad.**
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check` prolazi.
- [ ] **Step 5: Commit** — `git add resources/js/pages/assess/details.tsx resources/js/pages/assess/details.test.tsx resources/js/features/assess && git commit -m "feat(assess-ui): roof details page with loading and failure states"`

---

### Task 7: Sadržaj procjene — preporuka, pločice, grafikon, pravila

**Files:**
- Create: `resources/js/features/assess/lib/result-view.ts`, `resources/js/features/assess/lib/motion.ts`
- Create: `resources/js/features/assess/components/count-up.tsx`
- Create: `resources/js/features/assess/components/result/{recommendation-hero,stat-tiles,monthly-chart,rules-list,warnings-list,orientation-variants}.tsx`
- Test: `resources/js/features/assess/lib/result-view.test.ts`, `resources/js/features/assess/components/result/result-sections.test.tsx`

**Interfaces:**
- Consumes: `AssessResponse`, `AssessRequest`; `formatNumber`; `aspectLabel` (Task 2); `RoofTarget` (Task 3); `SourceMark` (Task 5); `copy`.
- Produces:
  - `type RuleRow = AssessResponse['recommendation']['rules'][number]`
  - `ruleStatus(rule: RuleRow): 'fired' | 'not_fired' | 'pending'` (`true` / `false` / `null`)
  - `rulesForDisplay(rules: RuleRow[], expanded: boolean): RuleRow[]` — prošireno: sva, redom; skraćeno: R1, R2, R3 uvijek, ostala sa `fired !== false`, osim R9 koje se prikazuje samo kad je `false` (tada blokira paket; kad je `true`, isto kaže R10); redosljed kao u ulazu
  - `regimeChips(regime: AssessResponse['recommendation']['regime']): string[]`
  - `heroSummary(result: AssessResponse): string` — po `result.heroText`, brojevi iz `result.inputs`; `(X kWh)` samo kad je `inputs.consumption.kind === 'kwh_year'`
  - `type StatTile = { key: 'production' | 'investment' | 'savings' | 'payback' | 'co2'; label: string; value: number | null; decimals: number; unit: string; caption: string; src: string | null; pending: boolean }`
  - `buildStatTiles(result: AssessResponse): StatTile[]` — 5 pločica redom iz `result.tiles`; `pending = value === null`; cijena po kWp = `investment / production.kwp`; faktor CO₂ = `co2 / kwh_year` (3 decimale). Krov van CG (`economics === null`, odluka M11): investicija, ušteda, rok povrata i CO₂ imaju `value: null` (prikaz „—", bez brojača), `src: null` (bez `SourceMark`), `pending: false` (nije „nepotvrđeno", nego ne važi) i opis `ne važi van Crne Gore`; pločica proizvodnje ostaje.
  - `monthlyBars(kwhMonth: number[]): { month: string; short: string; kwh: number }[]`
  - `packAction(result: AssessResponse): 'offer' | 'shared' | 'none'` — `pack_eligible && in_montenegro` → `offer`; inače R12 `fired === true` → `shared`; inače `none`
  - `describeRoof(result: AssessResponse, target: RoofTarget | null): string` — podnaslov `result.header`; tip krova iz `result.inputs.roof_type`; bez parcele prvo slovo veliko
  - `useReducedMotionPreference(): boolean` (`lib/motion.ts`) — `useReducedMotion() ?? false` iz `motion/react`; sve komponente toka pitaju samo ovaj hook (testovi ga mockuju)
  - `CountUp({ value, decimals, durationMs }: { value: number; decimals: number; durationMs: number })` — vizuelno skriven konačan tekst (`formatNumber`) + `aria-hidden` animirani prikaz (`animate` iz `motion/react`, `--ease-out`); uz reduced motion odmah konačan
  - `RecommendationHero({ result })`, `StatTiles({ result })`, `MonthlyChart({ result })`, `RulesList({ result })`, `WarningsList({ warnings }: { warnings: string[] })`, `OrientationVariants({ result })` (R6, odluka M15)

Izgled po `procjena-1440.png` / `-390.png`, kretanje po `MOTION.md` §3.3:
- **Hero:** tamna kartica `bg-ink-950`, `rounded-xl`; lijevo nadnaslov (`font-mono`, uppercase), broj `CountUp` 800 ms (`font-display`, 72 px desktop / 56 px telefon), `kWp` u `sun-400`, `SourceMark` za `production.kwp.src`, napomena; desno čipovi (prvi `bg-sun-500 text-ink-950`, ostali `bg-ink-800 text-white`) i `heroSummary`. Stanja „bez preporučene snage" nema: premala potrošnja dolazi kao 422 na `consumption.value` (Task 6).
- **Pločice:** mreža 5 kolona (telefon 2, CO₂ preko cijele širine); naziv, broj (`CountUp` 600 ms ili `—` bez brojača), jedinica `font-mono`, opis, `SourceMark src pending`. Ulaze redom (`opacity`, `y 12 → 0`, razmak 60 ms). CO₂ je jedna vrijednost (faktor `emission_factor_ifi`, odluka P1), ne raspon iz dizajna.
- **Grafikon:** Recharts `BarChart` u `ResponsiveContainer` visine 280 px, stubići `fill-ink-900` sa zaobljenim vrhom, ose `font-mono` `ink-400`, Y oznake kroz `formatNumber`, tooltip `{kwh} kWh`; stubić je svoj oblik (`shape`) sa `motion.rect` iz `motion/react` (`scaleY 0 → 1` odozdo, 500 ms, razmak 25 ms; reduced motion bez animacije); `SourceMark src={production.kwh_month.src}`; vizuelno skrivena `<table>` sa 12 redova (mjesec, kWh) za čitače ekrana; napomena o obrascu samo kad je `packAction === 'offer'`.
- **Pravila:** kartica sa naslovom, redovi (čip ID: `bg-ink-950 text-white` za `fired`, inače `bg-ink-100`; naslov; objašnjenje; red osnova `font-mono` 11 px; status desno: kvačica `success`, trougao `warning`, isprekidan krug `ink-400`); redovi ulaze sa razmakom 50 ms; dugme proširenja ispod.
- **Upozorenja:** `AssessAlert tone="warning"` sa naslovom `Upozorenja` i listom; ne prikazuje se kad je lista prazna.
- **Istočna i zapadna varijanta (R6):** kartica `bg-card` sa naslovom `result.variants` i po jednim redom za svaku stavku `recommendation.variants` redom iz odgovora (`Istok`/`Zapad`, `{formatNumber(kwh_year.value, 0)} kWh godišnje` + `SourceMark src={kwh_year.src} sources={result.sources}`); nema kartice kad je lista prazna. Brojeve računa `pvgis-assess`, frontend ih samo prikazuje.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
// result-view.test.ts
const a = showcaseAssessment();
it('builds the five tiles of the showcase roof', () => {
  expect(buildStatTiles(a)).toEqual([
    { key: 'production', label: 'Godišnja proizvodnja', value: 4994, decimals: 0, unit: 'kWh', caption: '1.280 kWh po kWp panela', src: a.production.kwh_year.src, pending: false },
    { key: 'investment', label: 'Investicija', value: 5070, decimals: 0, unit: '€', caption: 'oko 1.300 €/kWp', src: a.economics!.investment.src, pending: false },
    { key: 'savings', label: 'Godišnja ušteda', value: 508.23, decimals: 0, unit: '€', caption: 'sa PDV-om', src: a.economics!.savings_year.src, pending: false },
    { key: 'payback', label: 'Rok povrata', value: 10, decimals: 1, unit: 'god.', caption: 'investicija ÷ ušteda', src: a.economics!.payback_years.src, pending: false },
    { key: 'co2', label: 'Ušteda CO₂', value: 3691, decimals: 0, unit: 'kg/god.', caption: 'faktor 0,739 kg po kWh', src: a.economics!.co2_kg_year.src, pending: false },
  ]);
  expect(a.economics!.co2_kg_year.src).toBe('param:emission_factor_ifi');
  // stanje „tarife čekaju potvrdu" test postavlja sam (P5)
  const waiting = showcaseAssessment({ economics: { savings_year: { value: null }, payback_years: { value: null } } });
  expect(buildStatTiles(waiting).slice(2, 4)).toEqual([
    { key: 'savings', label: 'Godišnja ušteda', value: null, decimals: 0, unit: '€', caption: 'čeka potvrdu tarife', src: a.economics!.savings_year.src, pending: true },
    { key: 'payback', label: 'Rok povrata', value: null, decimals: 1, unit: 'god.', caption: 'zavisi od uštede', src: a.economics!.payback_years.src, pending: true },
  ]);
});
it('says the economics do not apply outside Montenegro', () => {
  const abroad: AssessResponse = { ...showcaseAssessment({ roof: { in_montenegro: false }, recommendation: { regime: 'out_of_scope', pack_eligible: false } }), economics: null };
  const tiles = buildStatTiles(abroad);
  expect(tiles.filter((t) => t.key !== 'production')).toEqual(
    (['investment', 'savings', 'payback', 'co2'] as const).map((key) => expect.objectContaining({ key, value: null, src: null, pending: false, caption: 'ne važi van Crne Gore' })));
  expect(tiles[0]).toMatchObject({ key: 'production', value: 4994 });
});
it('shows the design rules collapsed and all twelve expanded', () => {
  expect(rulesForDisplay(SHOWCASE_RULES, false).map((r) => r.id)).toEqual(['R1', 'R2', 'R3', 'R4', 'R10']);
  expect(rulesForDisplay(SHOWCASE_RULES, true)).toHaveLength(12);
  const refused = SHOWCASE_RULES.map((r) => (r.id === 'R9' ? { ...r, fired: false } : r.id === 'R10' ? { ...r, fired: false } : r));
  expect(rulesForDisplay(refused, false).map((r) => r.id)).toContain('R9');
  expect([true, false, null].map((fired) => ruleStatus({ ...SHOWCASE_RULES[0], fired }))).toEqual(['fired', 'not_fired', 'pending']);
});
it('writes the hero text like the design', () => {
  expect(heroSummary(a)).toBe('Ovoliki sistem godišnje proizvede otprilike koliko potrošiš (5.000 kWh) i manji je od tvoje priključne snage (11 kW). Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.');
  const bill = showcaseAssessment({ inputs: { consumption: { kind: 'bill_monthly_eur', value: 50, values: null } } });
  expect(heroSummary(bill)).toBe('Ovoliki sistem godišnje proizvede otprilike koliko potrošiš i manji je od tvoje priključne snage (11 kW). Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.');
  const limited = showcaseAssessment({ recommendation: { rules: SHOWCASE_RULES.map((r) => (r.id === 'R3' ? { ...r, fired: true } : r)) } });
  expect(heroSummary(limited)).toMatch(/^Snaga je ograničena tvojom priključnom snagom \(11 kW\)\. /);
  const billing = showcaseAssessment({ recommendation: { regime: 'net_billing', rules: SHOWCASE_RULES.map((r) => (r.id === 'R5' ? { ...r, fired: true, explanation: 'Višak struje se obračunava po cijeni umanjenoj za 5 %; ide redovni postupak kod CEDIS-a.' } : r)) } });
  expect(heroSummary(billing)).toMatch(/Višak struje se obračunava po cijeni umanjenoj za 5 %; ide redovni postupak kod CEDIS-a\.$/);
});
it('maps regime chips, months and the pack action', () => {
  expect(regimeChips('net_metering')).toEqual(['neto mjerenje', 'pojednostavljeni postupak']);
  expect(regimeChips('out_of_scope')).toEqual(['van obima Voltisa']);
  expect(monthlyBars(a.production.kwh_month.value)[6]).toEqual({ month: 'jul', short: 'j', kwh: 620 });
  expect(packAction(a)).toBe('offer');
  expect(packAction(showcaseAssessment({ roof: { in_montenegro: false }, recommendation: { pack_eligible: false } }))).toBe('none');
  const shared = showcaseAssessment({ recommendation: { pack_eligible: false, rules: SHOWCASE_RULES.map((r) => (r.id === 'R12' ? { ...r, fired: true } : r)) } });
  expect(packAction(shared)).toBe('shared');
});
it('describes the roof with parcel when the target matches', () => {
  expect(describeRoof(a, showcaseTarget())).toBe('Parcela 2090/144, K.O. Podgorica III · dvovodni krov, nagib 30°, gleda na jugozapad');
  expect(describeRoof(a, null)).toBe('Dvovodni krov, nagib 30°, gleda na jugozapad');
});
```

```tsx
// result-sections.test.tsx
it('never shows zero for missing savings', () => {
  const { rerender } = render(<StatTiles result={showcaseAssessment()} />);
  const savingsOf = () => screen.getByText('Godišnja ušteda').closest('article')!;
  expect(within(savingsOf()).getAllByText('508')).not.toHaveLength(0); // showcase: 508,23 € (seed P1)
  expect(within(savingsOf()).queryByText('nepotvrđeno')).toBeNull();
  rerender(<StatTiles result={showcaseAssessment({ economics: { savings_year: { value: null }, payback_years: { value: null } } })} />); // P5: test sam postavlja stanje
  const savings = savingsOf();
  expect(within(savings).getByText('—')).toBeInTheDocument();
  expect(within(savings).getByText('čeka potvrdu tarife')).toBeInTheDocument();
  expect(within(savings).getByText('nepotvrđeno')).toBeInTheDocument();
  expect(within(savings).queryByText(/^0/)).toBeNull();
  expect(screen.getByText('4.994')).toBeInTheDocument(); // vizuelno skriven konačan broj
});
it('shows the final number at once with reduced motion', () => {
  vi.mocked(useReducedMotionPreference).mockReturnValue(true); // vi.mock('../../lib/motion')
  render(<CountUp value={3.9} decimals={1} durationMs={800} />);
  expect(screen.getAllByText('3,9')).toHaveLength(2);
});
it('gives screen readers the monthly values', () => {
  render(<MonthlyChart result={showcaseAssessment()} />);
  const rows = screen.getAllByRole('row');
  expect(rows).toHaveLength(13); // zaglavlje + 12
  expect(within(screen.getByRole('row', { name: /jul/ })).getByText('620')).toBeInTheDocument();
});
it('expands the rule list and marks pending rules', () => {
  const pendingRoof = SHOWCASE_RULES.map((r) => (r.id === 'R2' ? { ...r, fired: null } : r)); // showcase ima R2 false; stanje „čeka parametar" postavlja test (P5)
  render(<RulesList result={showcaseAssessment({ recommendation: { rules: pendingRoof } })} />);
  expect(screen.getByText('Zašto 3,9 kWp?')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
  expect(screen.getByText('čeka parametar', { selector: '[data-status]' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Prikaži svih 12 pravila' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(12);
});
it('shows the east and west variants only when R6 gives them', () => {
  const { container, rerender } = render(<OrientationVariants result={showcaseAssessment()} />);
  expect(container).toBeEmptyDOMElement(); // primjer: variants []
  const kwh = (value: number, side: 'east' | 'west') => ({ value, unit: 'kWh', src: `param:orientation_yield_${side}_30` }); // izvor kao u pvgis-assess (N12)
  const north = showcaseAssessment({ recommendation: { variants: [
    { side: 'istok', aspect_deg: -90, kwh_year: kwh(4100, 'east') }, { side: 'zapad', aspect_deg: 90, kwh_year: kwh(4050, 'west') }] } });
  rerender(<OrientationVariants result={north} />);
  expect(screen.getByText('Istočna i zapadna varijanta')).toBeInTheDocument();
  expect(screen.getByText('4.100 kWh godišnje')).toBeInTheDocument();
  expect(screen.getByText('4.050 kWh godišnje')).toBeInTheDocument();
});
```

Pločica je `<article>`, red pravila `<li>`, status pravila ima atribut `data-status`.

- [ ] **Step 2: Pokreni — FAIL** — `npx vitest run resources/js/features/assess`.
- [ ] **Step 3: Implementiraj `result-view.ts`, `CountUp` i komponente po opisu.**
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check` prolazi.
- [ ] **Step 5: Commit** — `git add resources/js/features/assess && git commit -m "feat(assess-ui): recommendation, stat tiles, monthly chart and rules"`

---

### Task 8: Stranica `/procjena/{assessment}` i sljedeći koraci

**Files:**
- Modify: `resources/js/pages/assess/result.tsx` (ljuštura Faze A; props `assessment: string`)
- Create: `resources/js/features/assess/components/result/{assessment-header,stale-banner,next-steps}.tsx`
- Create: `resources/js/features/assess/assets/roof-thumb.jpg`
- Create: `resources/js/features/assess/index.ts`
- Test: `resources/js/pages/assess/result.test.tsx`

**Interfaces:**
- Consumes: Task 4 (`useAssessment`, `submitAssessment`, `AssessFailure`, `tariffsPending`), Task 3 (`loadDetailsSession`, `sameRoof`, `roofTargetFromRequest`, `resolveRoofTarget`, `formatPlaceName`), Task 2 (`formatDateTime`), Task 7 (sve sekcije, `describeRoof`, `packAction`); `usePage().props.auth.user`; `apiPost`; `useAssessmentStore.setDraft`; Wayfinder `assess.details`, `assess.result`, `pack`, `login`, `roofs.show`, `map`, `api.roofs.store`.
- Produces:
  - `AssessmentHeader({ result, target, onEdit }: { result: AssessResponse; target: RoofTarget | null; onEdit(): void })` — sličica `roof-thumb.jpg` (120 × 92, `rounded-lg`, `alt=""`), nadnaslov sa `formatDateTime(result.fetched_at)`, naslov, `describeRoof`, dugme `Izmijeni podatke`
  - `StaleBanner({ fetchedAt, onRetry }: { fetchedAt: string; onRetry: () => void })` — `AssessAlert tone="warning"`, tekst `result.stale`
  - `NextSteps({ result, isLoggedIn }: { result: AssessResponse; isLoggedIn: boolean })` — kartica „Sačuvaj i prati": gost → `Link` na `login.url({ query: { assessment: result.id } })` (dalje — email, potvrda prijave, čuvanje krova i `/moj-krov` — vodi `auth-roofs`); prijavljen → `apiPost(api.roofs.store.url(), { assessment_id: result.id })` pa `router.visit(roofs.show.url(roof.id))` (dugme `Čuvam…` dok traje; greška → tekst `result.next.saveError`); kartica dokumentacije po `packAction`: `offer` → `Link` na `pack.url(result.id)`, `shared` → objašnjenje R12 bez dugmeta, `none` → nema kartice
  - stranica `assess/result` (default export)
  - `features/assess/index.ts` — javni API za tok `chat`: `submitAssessment`, `AssessFailure`, `roofTargetFromMap`, `resolveRoofTarget`, `toAssessRequest`, `emptyDetailsForm`, `parseLocaleNumber`, `formatPlaceName`, `tariffsPending`, `indexParameters` (ulaz za `tariffsPending`), `packAction`, `rulesForDisplay`, `ruleStatus`, `buildStatTiles`, `RulesList`, `StatTiles`, `RecommendationHero`, `MonthlyChart`, `OrientationVariants` i tipovi `RoofTarget`, `DetailsForm`, `StatTile`, `ParameterIndex` (odluka N22: chat uvozi samo odavde, nikad iz `features/assess/lib/*`). Test pomoćnici (`test-support/`) nisu javni API: tok `chat` pravi svoju kopiju.

Ponašanje stranice:
1. `useAssessment(props.assessment)`: `loading` → skelet kao u `CalculatingView` bez liste koraka; `not_found` → kartica `result.notFound` sa dugmetom `Nova procjena` (`map.url()`); `error` → `AssessAlert tone="error"` (`failure.failed`) sa `Pokušaj ponovo` = `retry`.
2. `ready`: `AssessStepper current={3}`, `StaleBanner` kad `result.stale` (`fetchedAt = result.fetched_at`; retry = `submitAssessment(result.inputs)` pa `router.visit(assess.result.url(novi.id))`), `AssessmentHeader`, `RecommendationHero`, `WarningsList`, `OrientationVariants`, `StatTiles`, red sa `MonthlyChart` (7/12) i `RulesList` (5/12), `NextSteps`. Telefon: jedna kolona redom kao na `procjena-390.png`.
3. Krov za podnaslov: `loadDetailsSession()?.target` kad odgovara `result.inputs` (`sameRoof` sa `roofTargetFromRequest(result.inputs)`), inače `null`.
4. `Izmijeni podatke`: `setDraft(result.inputs)` (plitko spajanje zamijeni sve ključeve `AssessRequest`, pa je nacrt tačno `inputs`), pa `router.visit(assess.details.url())`. Detalji zatim rade nad krovom te procjene i njenim odgovorima (`resolveRoofTarget`, Task 6), i kad je na mapi u međuvremenu izabrana druga zgrada.
5. `<Head title="Procjena za tvoj krov" />`.
6. `roof-thumb.jpg`: isječak `docs/design/kadrovi/kadar-6-zelena-agenda-390.jpg` (kuća sa panelima, naš kadar), 240 × 184 px, JPEG ≤ 30 KB: `sips -c <visina> <širina> --cropOffset <y> <x> … && sips -Z 240 …`; uvoz kroz Vite (`import thumb from '../assets/roof-thumb.jpg'`).

- [ ] **Step 1: Napiši testove koji padaju** (mockovi i `beforeEach` kao u Task 6, plus `usePage: vi.fn(() => ({ props: { auth: { user: null } } }))`)

```tsx
const id = showcaseAssessment().id;
it('renders the assessment from memory', () => {
  useAssessmentStore.getState().setResult(showcaseAssessment());
  render(<Result assessment={id} />);
  expect(screen.getByRole('heading', { name: 'Procjena za tvoj krov' })).toBeInTheDocument();
  expect(screen.getByText(/u 10:45/)).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Pripremi dokumentaciju/ })).toHaveAttribute('href', pack.url(id));
  expect(apiGet).not.toHaveBeenCalledWith(expect.stringContaining('/api/assessments/'));
});
it('explains an unknown assessment', async () => {
  vi.mocked(apiGet).mockRejectedValue(new ApiError(404, 'Not Found'));
  render(<Result assessment="8f0c7c1e-0000-4000-8000-000000000000" />);
  expect(await screen.findByText('Ova procjena nije dostupna')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: 'Nova procjena' })).toHaveAttribute('href', map.url());
});
it('warns about a stale result with its date', () => {
  useAssessmentStore.getState().setResult(showcaseAssessment({ stale: true, fetched_at: '2026-11-20T08:00:00Z' }));
  render(<Result assessment={id} />);
  expect(screen.getByText('PVGIS trenutno ne odgovara')).toBeInTheDocument();
  expect(screen.getByText(new RegExp(formatDateTime('2026-11-20T08:00:00Z')))).toBeInTheDocument();
});
it('offers no documents outside Montenegro', () => {
  useAssessmentStore.getState().setResult({ ...showcaseAssessment({ roof: { in_montenegro: false }, recommendation: { regime: 'out_of_scope', pack_eligible: false } }), economics: null });
  render(<Result assessment={id} />);
  expect(screen.queryByRole('link', { name: /Pripremi dokumentaciju/ })).toBeNull();
  expect(screen.getAllByText('ne važi van Crne Gore')).toHaveLength(4);
});
it('sends a guest to login with the assessment and saves for a signed-in user', async () => {
  useAssessmentStore.getState().setResult(showcaseAssessment());
  const { unmount } = render(<Result assessment={id} />);
  expect(screen.getByRole('link', { name: /Sačuvaj i prati/ })).toHaveAttribute('href', login.url({ query: { assessment: id } }));
  unmount();
  vi.mocked(usePage).mockReturnValue({ props: { auth: { user: { id: 1, email: 'demo@voltis.test' } } } } as never);
  vi.mocked(apiPost).mockResolvedValue({ ...roofFixture, id: 7 });
  render(<Result assessment={id} />);
  fireEvent.click(screen.getByRole('button', { name: /Sačuvaj i prati/ }));
  await waitFor(() => expect(router.visit).toHaveBeenCalledWith(roofs.show.url(7)));
  expect(apiPost).toHaveBeenCalledWith(api.roofs.store.url(), { assessment_id: id });
});
it('goes back to the details with the inputs, even if the map now holds another building', () => {
  useMapStore.getState().select(overture as BuildingAtResponse);
  useAssessmentStore.getState().setDraft({ building_id: (overture as BuildingAtResponse).building_id, emapa_building_id: null, polygon: null, roof_type: 'flat', aspect_deg: null });
  useAssessmentStore.getState().setResult(showcaseAssessment());
  render(<Result assessment={id} />);
  fireEvent.click(screen.getByRole('button', { name: /Izmijeni podatke/ }));
  expect(useAssessmentStore.getState().draft).toEqual(SHOWCASE_REQUEST);
  expect(router.visit).toHaveBeenCalledWith(assess.details.url());
});
```

`roofFixture` je `@/fixtures/roof.json`; ako se polje ID-a zove drugačije, koristi ime iz `RoofResponse`.

- [ ] **Step 2: Pokreni — FAIL** — `npx vitest run resources/js/pages/assess/result.test.tsx`.
- [ ] **Step 3: Implementiraj stranicu, komponente, sličicu i `index.ts` po opisu.**
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check` prolazi.
- [ ] **Step 5: Commit** — `git add resources/js/pages/assess resources/js/features/assess && git commit -m "feat(assess-ui): assessment result page, stale state and next steps"`

---

### Task 9: Završna provjera toka

**Files:** samo ako postoje: `tests/**` redovi sa `->skip('tok: assess-ui')` i `// tok: assess-ui` (pravilo 6 README-a)

- [ ] **Step 1:** `grep -rn "tok: assess-ui" tests/` — za svaki nalaz skini `->skip('tok: assess-ui')` ili obriši red dataseta sa `// tok: assess-ui`. Očekuje se da nalaza nema (tok nema API ugovore).
- [ ] **Step 2: Vizuelna provjera nad primjerima.** `VITE_USE_FIXTURES=true npm run build`; u pregledaču na `https://voltis-assess-ui.test/procjena` u konzoli:
  ```js
  sessionStorage.setItem('voltis-assess', JSON.stringify({ v: 1, form: null, target: { source: 'emapa', buildingId: null, emapaId: 173393, roofCode: 'g',
    polygon: { type: 'Polygon', coordinates: [[[19.2772361, 42.4323531], [19.2773565, 42.4322291], [19.2772613, 42.4321798], [19.2772139, 42.43223], [19.2771435, 42.4323044], [19.2772361, 42.4323531]]] },
    outline: [[19.2772361, 42.4323531], [19.2773565, 42.4322291], [19.2772613, 42.4321798], [19.2772139, 42.43223], [19.2771435, 42.4323044], [19.2772361, 42.4323531]],
    aspectDeg: null, areaM2: 159.93, areaSrc: 'emapa', numFloors: null, buildingClass: null, roofShape: null,
    parcel: { parcelNo: '2090/144', cadastralMunicipality: 'Podgorica III', municipality: 'Podgorica' }, sources: {} } }))
  ```
  (prije slanja zamijeni `sources: {}` objektom `sources` iz `resources/js/fixtures/buildings-at.emapa.json`, da se vidi značka eMape uz površinu) pa osvježi. Uporedi sa `detalji-krova-1440.png` i `-390.png` (širine 1440 i 390), popuni primjer unosa (Dvovodni, 30°, 5.000 kWh, 11 kW, Trofazni, Ne, Porodična kuća), pošalji i uporedi stanje učitavanja i rezultat sa `stanje-ucitavanje-*` i `procjena-*`. Provjeri i `prefers-reduced-motion` (DevTools → Rendering). `/procjena/{id}` dobija običan string bez vezivanja modela, a `GET /api/assessments/:assessment` u režimu primjera vraća `assess.json`, pa se i osvježena stranica rezultata provjerava nad primjerom. Ako agent nema pregledač, ovaj korak preskoči i navedi ga u poruci orkestratoru. Na kraju `npm run build` bez `VITE_USE_FIXTURES`.
- [ ] **Step 3:** `php artisan test --compact` → sve PASS ili SKIPPED (kontrolni `serves every Inertia page` prolazi za `/procjena` i `/procjena/{assessment}`).
- [ ] **Step 4:** `vendor/bin/pint --dirty --format agent` i `vendor/bin/phpstan analyse` → bez grešaka (tok ne mijenja PHP).
- [ ] **Step 5:** `npm run types:check`, `npm run test`, `npm run build` → prolaze; ako postoji skripta `check`, `npm run check` → bez nalaza u fajlovima toka.
- [ ] **Step 6:** `git diff --name-only faza-a...HEAD` → samo `resources/js/pages/assess/**`, `resources/js/features/assess/**` i eventualni redovi iz Step 1.
- [ ] **Step 7: Commit** (samo ako je Step 1 nešto promijenio) — `git commit -am "test(assess-ui): enable stream contract checks"`
- [ ] **Step 8:** `hc send t151 "tok assess-ui: gotovo, stream/assess-ui, /procjena i /procjena/{id} po dizajnu (forma, učitavanje, 503/429, zastarjelo, pravila, grafikon, sljedeći koraci); javni API za chat u features/assess/index.ts; vizuelna provjera: <urađena/Faza C>"`
