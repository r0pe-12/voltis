# Tok `assess-ui` — Detalji krova i Procjena — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Napraviti stranice `/procjena` (Detalji krova: tip krova, nagib, potrošnja, priključak, popust, vrsta objekta) i `/procjena/{assessment}` (Procjena: preporučena snaga, proizvodnja, isplativost, CO₂, mjesečni grafikon, aktivirana pravila, sljedeći koraci), sa stanjima učitavanja, greške i zastarjelog rezultata, po dizajnu i nad JSON primjerima Faze A.

**Architecture:** Stranice u `resources/js/pages/assess/` su tanke: sklapaju komponente i hook-ove iz `resources/js/features/assess/`. Čista logika (parsiranje brojeva u crnogorskom formatu, orijentacija, model forme, pretvaranje u `AssessRequest`, priprema prikaza rezultata) je u `features/assess/lib/` i ima vitest testove bez DOM-a; komponente imaju testove sa `@testing-library/react`. Krov dolazi iz `useMapStore` (tok `map`) ili iz `sessionStorage`; forma se sinhronizuje u `useAssessmentStore.draft`; `POST /api/assess` ide kroz `@/lib/api`, a rezultat se pamti u `useAssessmentStore.result` i u `sessionStorage`, da `/procjena/{id}` radi i poslije osvježavanja.

**Tech Stack:** React 19, TypeScript, Inertia 3 (`router`, `Link`, `usePage`, `Head`), Wayfinder (`@/routes`), Tailwind v4 (tokeni iz `docs/design/tokens.json`), shadcn (`button`, `toggle-group`, `slider`, `skeleton`, `badge`), Recharts, `motion`, zustand (store-ovi Faze A), vitest + jsdom + `@testing-library/react`.

**Spec:** `docs/SPEC.md` §6.1 (krov, nagib, iskoristiva površina), §7 (pravila), §8 (isplativost), §12.1 (ekrani 2 i 3), §13 (kad se nudi paket); `docs/superpowers/specs/2026-12-04-voltis-design.md` §6.1–6.2 (`Sourced`, `POST /api/assess`), §10 (`stale`, 503), §12.2 (brojevi i izvori), §13 (CO₂ jedna vrijednost, ušteda sa PDV-om); plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 9 (rute, stranice, primjeri) i Task 10 (tipovi, `lib/api`, `lib/format`, `SourceBadge`, store-ovi, layout); dizajn `docs/design/export/{detalji-krova,procjena,stanje-ucitavanje,stanje-izvor-nedostupan}-{1440,390}.png`, `docs/design/MOTION.md` §3.3, §4, §5, `docs/design/tokens.json`, `docs/design/data/real-data.json`; tekstovi pravila iz `docs/superpowers/plans/2026-12-04-tok-rules.md`.

## Zahtjev za izmjenu ugovora

Orkestrator odlučuje prije pokretanja toka. Plan pretpostavlja da su oba prihvaćena; uz svaki stoji šta tok radi ako se odbije.

1. **`AssessResponse.inputs: AssessRequest` (vlasnik: Faza A tip i `assess.json`, implementira `pvgis-assess`).** Ekran Procjena prikazuje tekst sa korisnikovim brojevima („…koliko potrošiš (5.000 kWh) i manji je od tvoje priključne snage (11 kW)") i dugme „Izmijeni podatke". Procjena otvorena linkom ili poslije osvježavanja dolazi iz `GET /api/assessments/{id}`, a odgovor nema unos. Kolona `assessments.inputs` već postoji (normalizovan oblik `AssessInputMapper::toArray` iz plana `pvgis-assess`). Minimalno: ključ `inputs` na vrhu odgovora (= `assessments.inputs`), u `assess.json` = `assess.request.json`. **Ako se odbije:** mijenja se samo `assessmentMeta()` (Task 4): `inputs = null`; tekst preporuke ide bez brojeva u zagradama, a „Izmijeni podatke" vraća samo nacrt iz `useAssessmentStore.draft`.
2. **`ApiError.errors: Record<string, string[]>` (vlasnik: Faza A `lib/api.ts`).** Za 422 Laravel vraća `{ message, errors }`, a `ApiError` nosi samo `status` i `message`. Kad je potrošnja zadata iznosom računa, a tarife nijesu potvrđene, `POST /api/assess` vraća 422 na `consumption.value` (T1 iz plana `pvgis-assess`). UI tu poruku prikazuje ispod polja potrošnje i nudi unos u kWh, pa mora znati polje. Minimalno: `ApiError.errors` = `errors` iz tijela odgovora 422, inače `{}`. **Ako se odbije:** `submitAssessment` (Task 4) za 422 vraća `fieldErrors: {}`, a stranica (Task 6) poruku servera vezuje za potrošnju samo kad je poslat račun (`consumption.kind === 'bill_monthly_eur'`); inače ide u gornju poruku.

**Već u ugovoru (pinovi t151), plan ih samo koristi:**
- `AssessResponse.stale` i `AssessResponse.fetched_at` (ZIU-2 iz plana `pvgis-assess`); zastarjeli rezultat se prikazuje kao posljednji podatak sa datumom.
- `GET /api/assessments/{assessment}` → `AssessResponse` (`api.assessments.show`, ZIU-5) za `/procjena/{id}` poslije osvježavanja.
- `AssessRequest.emapa_building_id?: number | null` (ZIU-1, dizajn spec §6.2): mapa ga upisuje u `useAssessmentStore.draft` za eMapa zgradu; ovaj tok ga šalje u `POST /api/assess` (`RoofTarget.emapaId`).
- `roof_type` iz `useAssessmentStore.draft` (upisuje ga mapa prije prelaska na `/procjena`) ima prednost nad `suggestRoofType`, i kad se krov promijeni (plan `2026-12-04-tok-map.md`, tačka 3).
- 422 na `consumption.value` za račun bez potvrđenih tarifa (T1): poruka ispod polja i dugme `Unesi u kWh`.
- „Sačuvaj i prati" (dizajn spec §6.3, plan `2026-12-04-tok-auth-roofs.md`): prijavljen → `POST /api/roofs` sa `RoofStoreRequest = { assessment_id }`; gost → `/prijava?assessment=<uuid>`, a dalje (email, potvrda prijave, čuvanje krova, `/moj-krov`) vodi `auth-roofs`.
- CO₂ je jedna vrijednost (IFI faktor), bez raspona.
- `BuildingAtResponse.geometry` je uvijek `Polygon` (plan `buildings-import`, zahtjev 3).

## Global Constraints

- Tok mijenja **samo** `resources/js/pages/assess/` i `resources/js/features/assess/`. Jedine dozvoljene izmjene fajlova Faze A su u posljednjem zadatku (skidanje `->skip('tok: assess-ui')` i brisanje redova `// tok: assess-ui`, ako postoje). `contracts.ts`, `fixtures/`, `stores/`, `lib/api.ts`, `lib/format.ts`, `components/` (uključujući `source-badge.tsx` i `ui/*`), `layouts/`, `app.tsx`, `app.css`, `vite.config.ts`, `package.json` se samo čitaju. Nema novih npm paketa.
- Prije koda aktiviraj skill-ove `inertia-react-development`, `wayfinder-development` i `tailwindcss-development`.
- Tekst za korisnika je na crnogorskom (latinica, ijekavica) i tačno kao u sekciji **Tekstovi** ispod; svi tekstovi žive u `features/assess/copy.ts`. Kod, imena i komentari su na engleskom.
- Brojevi kroz `formatNumber` iz `@/lib/format` (`sr-Latn-ME`): kWh, €, kg, kWh po kWp i m² bez decimala osim površine (2 decimale: 159,93); kWp i kW najviše 1 decimala bez nule na kraju (3,9; 11) i emisioni faktor najviše 2 (0,83) kroz `formatCompact` (Task 2); stepeni bez decimala; rok povrata 1 decimala. Datum `formatDate` iz `@/lib/format`, vrijeme `formatTime` (Task 2), oba u `Europe/Podgorica`.
- **Nema konstanti ni izmišljenih vrijednosti:** frontend ne računa proizvodnju, uštedu, najveću snagu krova ni pragove; svaki broj dolazi iz odgovora API-ja ili iz `GET /api/parameters`. `null` se prikazuje kao „—" uz stanje („čeka potvrdu tarife", „nepotvrđeno", „čeka parametar", „računa se u procjeni"), nikad kao 0. Dozvoljene UI konstante: ponuđeni nagibi 10/20/30/40°, klizač 0–60°, korak napretka 800 ms, pravila R1–R3 uvijek vidljiva u skraćenoj listi.
- Uz svaki broj stoji `<SourceBadge>` (FR-14) kad je njegov `src` u rječniku `sources`; vrijednost koja čeka tarifu dobija oznaku „nepotvrđeno".
- Pregledač zove samo naš API kroz `@/lib/api` (`apiGet`, `apiPost`). Putanje stranica i API-ja iz Wayfinder-a (`@/routes`, `.url()`), nikad ručno pisani URL. U planu `api.assess`, `assess.result`, `pack` … označavaju Wayfinder rutu tog imena (tačan uvoz po Task 1).
- Tokeni: samo Tailwind klase iz tokena Faze A (`bg-sun-500`, `text-ink-950`, `bg-card`, `border-border`, `font-display`, `font-mono`, `rounded-lg`, `shadow-md` …); bez heks boja u komponentama.
- Kretanje po `MOTION.md` §3.3: animira se samo `opacity` i `transform`; uz `prefers-reduced-motion` (`useReducedMotion()` iz `motion`) sve je odmah u krajnjem stanju, skelet ne pulsira; brojači imaju vizuelno skriven konačan tekst, a animirani prikaz `aria-hidden`.
- Responzivno po okvirima 1440 i 390; mete dodira najmanje 44 × 44 px; forma radi samo tastaturom (radio grupe, `fieldset`/`legend`, greške preko `aria-describedby`).
- Testovi: vitest + jsdom + `@testing-library/react` (`fireEvent`; `user-event` nije instaliran). Nijedan test ne ide na mrežu: `@/lib/api` i `router` iz `@inertiajs/react` se mockuju (`vi.mock`). Radix komponente u jsdom-u traže `installDomShims()` (Task 5).
- Rad nad primjerima: dok `pvgis-assess` nije spojen, ručna provjera ide sa `VITE_USE_FIXTURES=true` (Faza A `lib/api.ts`).

**Pretpostavljena polja ugovora** (provjera u Task 1; ako se ime razlikuje, u kodu i testovima važi `contracts.ts`):

| Tip / store | Polja koja plan koristi |
|---|---|
| `AssessRequest` | `building_id`, `emapa_building_id`, `polygon`, `roof_type`, `tilt_deg`, `aspect_deg`, `consumption {kind, value, values}`, `connection_kw`, `phases`, `has_discount`, `building_type`, `overrides {kwp, price_per_kwp, usable_factor, panel_wp_per_m2}` |
| `AssessResponse` | `id`; `roof.{area_m2, usable_area_m2, max_kwp, aspect_deg, tilt_deg}` (`Sourced`), `roof.centroid`, `roof.in_montenegro`; `production.{kwp, kwh_year, kwh_month, specific_yield}`; `recommendation.{kwp, regime, pack_eligible, rules[{id, fired, title, explanation, basis}], warnings: string[]}`; `economics.{investment, savings_year, payback_years, co2_kg_year}`; `sources`; `fetched_at`, `stale`; uz Zahtjev 1 `inputs` |
| `BuildingAtResponse` | `source`, `geometry` (uvijek `Polygon`), `area_m2`, `height_m`, `num_floors`, `roof_shape`, `roof_code`, `parcel {parcel_no, cadastral_municipality, municipality}` (Overture: `null`), `building_id`, `emapa_id`, `sources` |
| `ParametersResponse` | `parameters: ParameterItem[]`, `ParameterItem = { key, value: number \| null, unit, valid_from, valid_to, source: SourceInfo }` |
| `ApiError` | `status`, `message`; uz Zahtjev 2 `errors: Record<string, string[]>` |
| `useMapStore` | `selection` (`{kind:'building', building}` \| `{kind:'drawn', polygon}` \| `null`), `aspectDeg` |
| `useAssessmentStore` | `draft: Partial<AssessRequest>` (mapa upisuje `building_id`, `emapa_building_id`, `polygon`, `roof_type`, `aspect_deg`), `result: AssessResponse \| null`, `setDraft`, `setResult`, `reset` |

## Tekstovi (`features/assess/copy.ts`)

`{x}` je umetnuta vrijednost. Isti tekst se ne piše na dva mjesta.

| Ključ | Tekst |
|---|---|
| `stepper` | `Krov` · `Detalji` · `Procjena` |
| `details.title` | `Detalji krova` |
| `details.subtitle` | dijelovi spojeni sa ` · `: `K.O. {ko}` (ako ima parcelu), `krov {površina} m²` (ako je poznata), `gleda na {strana}` (ako je poznat azimut; ravan krov: `paneli gledaju na jug`); bez parcele i površine: `Nacrtani krov` za `drawn`, `Zgrada sa mape` za `overture` |
| `roofType` | naslov `Tip krova`; `Ravan` / `paneli na nosačima`; `Jednovodni` / `jedna kosa ploha`; `Dvovodni` / `dvije plohe, sljeme`; telefon: `Ravan`, `Jednovod.`, `Dvovodni`; greška `Izaberi tip krova.` |
| `tilt` | naslov `Nagib krova`; pomoć `Izaberi sličicu najbližu svom krovu. Ne moraš znati tačan ugao.`; kartice `10°`/`blag`, `20°`/`umjeren`, `30°`/`najčešći`, `40°`/`strm`; klizač `ili unesi tačan nagib`; ravan krov: naslov `Nagib panela na nosačima`, pomoć `Ako ne izabereš, Voltis uzima najbolji nagib za tvoje mjesto (PVGIS).`, vrijednost `najbolji (PVGIS)`, dugme `Vrati na najbolji`; kosi krov bez podrazumijevanog nagiba: vrijednost `podrazumijevano (Voltis)` |
| `consumption` | naslov `Potrošnja struje`; pomoć `Sa računa. Dovoljan je jedan od tri načina.`; segmenti `Godišnje (kWh)` · `Mjesečni račun (€)` · `12 mjeseci` (telefon `Godišnje` · `Račun €` · `12 mj.`); `Godišnja potrošnja` / `Zbir 12 računa ili podatak sa godišnjeg obračuna.`; `Prosječan mjesečni račun` / `Iznos sa računa, sa PDV-om.`; napomena kad tarife čekaju potvrdu `Iz računa još ne možemo izračunati kWh: tarife čekaju potvrdu. Ako možeš, upiši potrošnju u kWh.`; `Potrošnja po mjesecima` / `Prepiši kWh sa 12 posljednjih računa.`; greške `Upiši godišnju potrošnju u kWh, broj veći od 0.`, `Upiši iznos računa u eurima, broj veći od 0.`, `Upiši potrošnju za svih 12 mjeseci; zbir mora biti veći od 0.`; dugme `Unesi u kWh` (u režimu računa, uz napomenu o tarifama ili grešku servera); greška servera za `consumption.value` (422) se prikazuje doslovno, bez prevoda |
| `connection` | naslov `Priključak`; pomoć `Podaci sa računa ili iz ugovora o priključenju.`; `Priključna snaga` / `Najveća snaga koju priključak smije da povuče. Piše na računu.`; `Vrsta priključka`: `Monofazni` · `Trofazni` / `Piše na računu ili na brojilu.`; greške `Upiši priključnu snagu u kW, broj veći od 0.`, `Izaberi vrstu priključka.` |
| `household` | `Imaš popust na struju?`: `Ne` · `Da`; `Vrsta objekta`: `Porodična kuća` (`house`), `Stambena zgrada sa više stanova` (`apartment_building`), `Drugo` (`other`) |
| `advanced` | dugme `Napredno: tvoje vrijednosti (nije obavezno)`; `Snaga sistema koju želiš` kWp / `Prazno = Voltis preporučuje.`; `Cijena po kWp iz tvoje ponude` € / `Prazno = {cijena} €/kWp iz parametara.` (bez vrijednosti: `Prazno = vrijednost iz parametara.`); `Iskoristivi dio krova` % / `Dio krova na koji staju paneli.`; `Snaga panela po m²` Wp/m² / `Iz deklaracije panela.`; greške `Upiši broj veći od 0.`, `Upiši procenat od 1 do 100.` |
| `summary` | `Površina krova`, `Najveća snaga krova`, `Strana krova`, `Promijeni na mapi`; nepoznato `računa se u procjeni`; ravan krov `jug · paneli na nosačima`; poznat azimut `{strana} · {°}°` |
| `cta` | `Izračunaj procjenu`; ispod `Bez prijave. Rezultat stiže za nekoliko sekundi.` |
| `empty` | `Prvo izaberi krov` / `Klikni svoju zgradu na mapi ili nacrtaj krov, pa se vrati ovdje.` / dugme `Otvori mapu` |
| `calculating` | `Računam procjenu…`; koraci `Površina i strana krova`, `Horizont terena (PVGIS)`, `Proizvodnja po mjesecima (PVGIS)`, `Pravila i isplativost`; ispod `Obično traje manje od 5 s.` |
| `failure` | `unavailable`: `Procjena trenutno nije moguća` / `PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Ništa ne izmišljamo — pokušaj ponovo za nekoliko minuta.`; `throttled`: `Previše procjena za kratko vrijeme` / `Sačekaj minut pa pokušaj ponovo.`; `invalid`: `Provjeri unesene podatke` / poruka servera; `failed`: `Procjena nije stigla` / `Provjeri vezu sa internetom i pokušaj ponovo.`; dugme `Pokušaj ponovo` |
| `result.header` | nadnaslov `Procjena · {datum} u {vrijeme}` (CSS `uppercase`); naslov `Procjena za tvoj krov`; podnaslov `Parcela {broj}, K.O. {ko} · ` (ako je poznata) + `{tip} krov, nagib {n}°, gleda na {strana}` (`ravan`/`jednovodni`/`dvovodni`; bez unosa `Nagib {n}°, gleda na {strana}`); dugme `Izmijeni podatke` |
| `result.hero` | `Preporučena snaga sistema`; jedinica `kWp`; ispod `kWp je snaga panela na punom suncu.`; čipovi `net_metering` → `neto mjerenje`, `pojednostavljeni postupak`; `net_billing` → `neto obračun`, `redovni postupak`; `out_of_scope` → `van obima Voltisa` |
| `result.heroText` | ograničenje: bez ograničenja `Ovoliki sistem godišnje proizvede otprilike koliko potrošiš{ (X kWh)}` + (R3 `false`) ` i manji je od tvoje priključne snage{ (Y kW)}` + `.`; R2 `true` → `Snaga je ograničena veličinom krova.`; R3 `true` → `Snaga je ograničena tvojom priključnom snagom{ (Y kW)}.`; `overrides.kwp` → `Ovo je snaga koju si sam izabrao.`; režim: `net_metering` → `Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.`; `net_billing` → `explanation` pravila R5; `out_of_scope` → prvo upozorenje ili `Ovaj sistem je van obima Voltisa.` |
| `result.tiles` | `Godišnja proizvodnja` kWh / `{x} kWh po kWp panela`; `Investicija` € / `oko {x} €/kWp` (bez vrijednosti `čeka cijenu`); `Godišnja ušteda` € / `sa PDV-om` (bez vrijednosti `čeka potvrdu tarife`); `Rok povrata` `god.` / `investicija ÷ ušteda` (bez vrijednosti `zavisi od uštede`); `Ušteda CO₂` `kg/god.` / `faktor {x} kg po kWh` |
| `result.chart` | `Proizvodnja po mjesecima` / `kWh · klimatski prosjek 2005–2023`; mjeseci `jan feb mar apr maj jun jul avg sep okt nov dec` (telefon `j f m a m j j a s o n d`); ispod, samo uz paket: `Ovih 12 vrijednosti ide i u CEDIS obrazac 153-DEV-001.` |
| `result.rules` | `Zašto {kWp} kWp?` / `Aktivirana pravila ekspertnog sistema`; statusi `aktivirano`, `nije aktivirano`, `čeka parametar`; red osnova `Osnov · {basis}` (+ ` · čeka parametar` za `fired: null`); dugme `Prikaži svih {n} pravila` / `Prikaži manje`; upozorenja naslov `Upozorenja` |
| `result.next` | `Sačuvaj i prati` / `Prijava emailom, bez lozinke. Svaki dan poredimo očekivano, izmjereno i stvarno.` / dugme `Sačuvaj i prati` (u toku `Čuvam…`; greška `Krov nije sačuvan. Pokušaj ponovo.`); `Pripremi dokumentaciju` / `Obrasci 153-DEV-001, 153-DEV-002 i Prilog 1, popunjeni tehničkim podacima ovog krova.` / dugme `Pripremi dokumentaciju`; zgrada: `Zgrada sa više stanova` / `explanation` pravila R12 |
| `result.stale` | `PVGIS trenutno ne odgovara` / `Prikazujemo posljednju sačuvanu procjenu od {datum} u {vrijeme}. Ništa ne izmišljamo.` / `Pokušaj ponovo` |
| `result.notFound` | `Ova procjena nije dostupna` / `Možda je link pogrešan ili je procjena napravljena u drugom pregledaču.` / dugme `Nova procjena` |

## Review Focus

1. **Broj u crnogorskom formatu** — korisnik upiše „5.000" kWh ili „3,9" kW; mora otići 5000 i 3,9, ne 5 ni greška. → testovi u Task 2 i Task 6.
2. **Osvježena stranica ili link `/procjena/{id}` bez stanja u memoriji** — procjena iz `sessionStorage` ili API-ja, inače stanje „Ova procjena nije dostupna"; nikad prazan ekran ni pad. → Task 4 i Task 8.
3. **`null` i `needs_source`** (ušteda, rok povrata, najveća snaga krova, R2 `fired: null`) — „—" uz „nepotvrđeno"/„čeka parametar", nikad „0 €", „NaN" ni brojač. → Task 5 i Task 7.
4. **PVGIS ne odgovara (503), throttle (429), 422 na potrošnji, dupli klik** — jedna poruka na crnogorskom (422 na `consumption.value` ispod polja potrošnje, uz `Unesi u kWh` za račun), unos ostaje, ide tačno jedan zahtjev; zastarjeli rezultat (`stale`) nosi datum. → Task 4, Task 6 i Task 8.
5. **Krov van CG, zgrada sa više stanova, snaga iznad priključka** — nema dugmeta „Pripremi dokumentaciju"; za zgradu stoji objašnjenje R12. → Task 7 i Task 8.

Dodatno pokriveno u zadacima: ravan krov ne šalje azimut sa mape (Task 3), izbor druge zgrade briše stari tip krova (Task 6), prazan mjesec u unosu po mjesecima (Task 3).

---

### Task 1: Provjera okruženja toka

**Files:** – (samo provjera, bez commit-a)

- [ ] **Step 1:** `git merge-base --is-ancestor faza-a HEAD && git branch --show-current` → `stream/assess-ui`.
- [ ] **Step 2:** `php artisan test --compact` → sve PASS ili SKIPPED; `npm run types:check && npm run test && npm run build` → prolaze.
- [ ] **Step 3:** `sed -n '1,400p' resources/js/types/contracts.ts` — zapiši tačna imena polja tipova iz tabele „Pretpostavljena polja ugovora". `AssessResponse` ima `fetched_at` i `stale` (uz Zahtjev 1 i `inputs`); `AssessRequest` ima `emapa_building_id`; postoji `RoofStoreRequest` sa `assessment_id`; `ParametersResponse` je `{ parameters: ParameterItem[] }`; uz Zahtjev 2 `ApiError` ima `errors`. Svako odstupanje upiši na vrh svog radnog dnevnika i koristi imena iz `contracts.ts`.
- [ ] **Step 4:** `ls resources/js/fixtures/ && grep -c '' resources/js/fixtures/{assess,assess.request,buildings-at.emapa,buildings-at.overture,parameters}.json` → svih pet postoji. `assess.json` sadrži `4994`, `1280.4`, `3900`, `4145` i 12 mjesečnih vrijednosti (`246` … `219`); `parameters.json` sadrži ključeve `price_per_kwp`, `default_tilt_sloped`, `usable_factor`, `panel_wp_per_m2`, `discount_rate_a`, `energy_price_vt` (ako fali neki, Task 4 test gradi `ParametersResponse` sam).
- [ ] **Step 5:** `sed -n '1,200p' resources/js/stores/{map,assessment}.ts resources/js/lib/{api,format}.ts resources/js/components/source-badge.tsx` → postoje `useMapStore`, `useAssessmentStore`, `apiGet`, `apiPost`, `ApiError`, `formatNumber`, `formatDate`, `SourceBadge` sa potpisima iz Faze A Task 10. Zapiši kako `lib/api.ts` bira primjer u režimu `VITE_USE_FIXTURES`.
- [ ] **Step 6:** `cat resources/js/pages/assess/{details,result}.tsx resources/js/app.tsx routes/web/pages.php` → ljušture postoje; zapiši kako stranica dobija layout i props (`result` dobija `assessment: string`) i da li `/procjena/{assessment}` koristi vezivanje modela. `ls resources/js/routes resources/js/routes/api` → postoje `map`, `assess.details`, `assess.result`, `pack`, `login`, `roofs.show`, `api.assess`, `api.parameters`, `api.roofs.store`, `api.assessments.show`.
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
  expect(formatCompact(0.83, 2)).toBe('0,83');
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
- Consumes: `parseLocaleNumber`, `formatInputNumber` (Task 2); tipovi `AssessRequest`, `AssessResponse`, `BuildingAtResponse`, `SourceInfo`; `useMapStore` (tip `selection`).
- Produces:
  - `type RoofType = 'flat' | 'mono' | 'gable'`; `type BuildingType = 'house' | 'apartment_building' | 'other'`
  - `type RoofTarget = { source: 'emapa' | 'overture' | 'drawn'; buildingId: string | null; emapaId: number | null; polygon: GeoJSON.Polygon | null; outline: [number, number][] | null; aspectDeg: number | null; areaM2: number | null; numFloors: number | null; roofShape: string | null; roofCode: string | null; parcel: { parcelNo: string; cadastralMunicipality: string; municipality: string } | null; sources: Record<string, SourceInfo> }`
  - `roofTargetFromMap(selection: MapSelection, aspectDeg: number | null): RoofTarget | null` (`MapSelection` = tip `useMapStore.getState().selection`). eMapa → `polygon` = `geometry` (uvijek `Polygon`), `buildingId: null`, `emapaId` = `emapa_id`; Overture → `buildingId` = `building_id`, `polygon: null`, `emapaId: null`; nacrtan → `polygon`, `emapaId: null`. `outline` = prvi prsten geometrije u svakom slučaju; `roofCode` = `roof_code`.
  - `roofTargetFromRequest(request: Partial<AssessRequest>): RoofTarget | null` — krov iz nacrta ili `inputs` kad nema ni mape ni sesije (link na drugom uređaju): `emapa_building_id` → `emapa`, inače `building_id` → `overture`, inače `polygon` → `drawn`, inače `null`; `polygon`/`outline` iz `polygon`, `aspectDeg = aspect_deg ?? null`, ostala polja `null`, `sources: {}`
  - `suggestRoofType(target: RoofTarget): RoofType | null` — samo kad nacrt nema `roof_type` (pravilo kao `roofTypeHint` toka `map`): eMapa `roofCode` `g` → `gable`; Overture `roofShape`: `flat` → `flat`, `gabled` → `gable`, `skillion` → `mono`; ostalo i nacrtan krov → `null`
  - `suggestBuildingType(target: RoofTarget): BuildingType` — `numFloors ≥ 3` → `apartment_building` (SPEC §7), inače `house`
  - `sameRoof(a: RoofTarget | null, b: RoofTarget | null): boolean` — isti `emapaId`, isti `buildingId`, ili isti `JSON.stringify(polygon)`
  - `type ConsumptionKind = 'kwh_year' | 'bill_monthly_eur' | 'kwh_monthly'`; `type OverrideKey = 'kwp' | 'price_per_kwp' | 'usable_factor' | 'panel_wp_per_m2'`
  - `type DetailsForm = { roofType: RoofType | null; tiltDeg: number | null; tiltTouched: boolean; consumptionKind: ConsumptionKind; consumptionText: string; monthlyTexts: string[] /* 12 */; connectionText: string; phases: 1 | 3 | null; hasDiscount: boolean; buildingType: BuildingType; overrideTexts: Record<OverrideKey, string> /* usable_factor u procentima */ }`
  - `type DetailsAction = { type: 'roofType'; value: RoofType; defaultTiltSloped: number | null } | { type: 'tilt'; value: number } | { type: 'resetTilt'; defaultTiltSloped: number | null } | { type: 'defaults'; defaultTiltSloped: number | null } | { type: 'retarget'; target: RoofTarget; roofType: RoofType | null; defaultTiltSloped: number | null } | { type: 'consumptionKind'; value: ConsumptionKind } | { type: 'consumptionText'; value: string } | { type: 'monthText'; index: number; value: string } | { type: 'connectionText'; value: string } | { type: 'phases'; value: 1 | 3 } | { type: 'discount'; value: boolean } | { type: 'buildingType'; value: BuildingType } | { type: 'overrideText'; key: OverrideKey; value: string }`
  - `detailsFormReducer(form: DetailsForm, action: DetailsAction): DetailsForm`
  - `emptyDetailsForm(target: RoofTarget | null, defaultTiltSloped: number | null): DetailsForm` — `roofType = suggestRoofType`, `phases: null`, `hasDiscount: false`, `buildingType = suggestBuildingType` (bez krova `house`), `consumptionKind: 'kwh_year'`, prazni tekstovi
  - `formFromRequest(draft: Partial<AssessRequest>, base: DetailsForm): DetailsForm` — prepisuje samo polja forme koja postoje u `draft` (`building_id`, `emapa_building_id`, `polygon`, `aspect_deg` pripadaju krovu i preskaču se); brojevi kroz `formatInputNumber`; `tiltTouched = draft.tilt_deg != null`
  - `type DetailsErrors = Partial<Record<'roofType' | 'consumption' | 'connection' | 'phases' | OverrideKey, string>>`
  - `validateDetailsForm(form: DetailsForm): DetailsErrors` (tekstovi iz `copy.ts`)
  - `toAssessRequest(form: DetailsForm, target: RoofTarget): AssessRequest` — samo za formu bez grešaka; `emapa_building_id = target.emapaId`
  - `toDraft(form: DetailsForm, target: RoofTarget | null): Partial<AssessRequest>` — samo polja koja se mogu pročitati, uz `building_id`, `emapa_building_id`, `polygon`, `aspect_deg` krova
  - `session.ts`: `saveDetailsSession(state: { target: RoofTarget; form: DetailsForm | null }): void`, `loadDetailsSession(): { target: RoofTarget; form: DetailsForm | null } | null` (ključ `voltis-assess`, oblik `{ v: 1, target, form }`), `rememberAssessment(result: AssessResponse): void`, `recallAssessment(id: string): AssessResponse | null` (ključ `voltis-assess-result`, samo posljednja). Svako čitanje i pisanje u `try/catch`; neispravan JSON ili drugi `v` → `null`.
  - `test-support/showcase.ts`: `showcaseTarget(): RoofTarget` (= `roofTargetFromMap` nad `@/fixtures/buildings-at.emapa.json`, azimut 54), `SHOWCASE_REQUEST: AssessRequest` (= `@/fixtures/assess.request.json` sa `emapa_building_id: 173393`, jer je showcase krov eMapa zgrada 173393; jednak zahtjevu iz Step 1), `SHOWCASE_RULES` (12 pravila: `fired` redom `[true, null, false, true, false, false, false, false, true, true, false, false]`; naslovi i objašnjenja R1–R4 i R10 sa ekrana `procjena-1440.png`, ostala `Pravilo Rn`), `showcaseAssessment(overrides?: DeepPartial<AssessResponse>): AssessResponse` (= `@/fixtures/assess.json` + `SHOWCASE_RULES` + `fetched_at: '2026-12-04T09:45:49Z'`, `stale: false`, `inputs: SHOWCASE_REQUEST`; `overrides` se spajaju rekurzivno, a nizovi se zamjenjuju; `DeepPartial<T>` je definisan u istom fajlu), `showcaseParameterIndex(): ParameterIndex` (izvori `param:price_per_kwp`, `param:usable_factor`, `param:panel_wp_per_m2`, `param:discount_rate_a` sa `needs_source: true`, `param:default_tilt_sloped`, `emapa`, `voltis`, `pvgis`, `rules` sa `false`; vrijednosti `default_tilt_sloped: 30`, `price_per_kwp: 1000`, `usable_factor`, `panel_wp_per_m2`, `energy_price_vt`, `energy_price_nt` = `null`). Tip `ParameterIndex` uvozi iz `lib/parameters.ts` (Task 4) — do tada ga definiši tamo kao tip bez funkcija.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
// roof-target.test.ts
import emapa from '@/fixtures/buildings-at.emapa.json';
import overture from '@/fixtures/buildings-at.overture.json';
it('takes the eMapa outline as the polygon to assess', () => {
  const t = roofTargetFromMap({ kind: 'building', building: emapa as BuildingAtResponse }, 54)!;
  expect(t).toMatchObject({ source: 'emapa', buildingId: null, emapaId: 173393, roofCode: 'g', aspectDeg: 54, areaM2: 159.93 });
  expect(t.polygon?.type).toBe('Polygon');
  expect(t.parcel?.parcelNo).toBe('2090/144');
  expect(t.outline).toHaveLength(6);
});
it('sends the Overture id instead of a polygon', () => {
  const t = roofTargetFromMap({ kind: 'building', building: overture as BuildingAtResponse }, null)!;
  expect(t.source).toBe('overture');
  expect(t.buildingId).toBe((overture as BuildingAtResponse).building_id);
  expect(t.polygon).toBeNull();
  expect(t.emapaId).toBeNull();
});
it('keeps a drawn polygon and returns null without selection', () => {
  const polygon = SHOWCASE_REQUEST.polygon!;
  expect(roofTargetFromMap({ kind: 'drawn', polygon }, 10)).toMatchObject({ source: 'drawn', polygon, buildingId: null, areaM2: null, parcel: null });
  expect(roofTargetFromMap(null, null)).toBeNull();
});
it('rebuilds a roof from saved inputs', () => {
  expect(roofTargetFromRequest(SHOWCASE_REQUEST)).toMatchObject({ source: 'emapa', emapaId: 173393, polygon: SHOWCASE_REQUEST.polygon, aspectDeg: 54, areaM2: null });
  expect(roofTargetFromRequest({ building_id: 'ovt-1', polygon: null })).toMatchObject({ source: 'overture', buildingId: 'ovt-1', outline: null });
  expect(roofTargetFromRequest({ consumption: SHOWCASE_REQUEST.consumption })).toBeNull();
});
it.each([['flat', 'flat'], ['gabled', 'gable'], ['skillion', 'mono'], ['hipped', null], [null, null]])(
  'suggests Overture %s → %s', (shape, type) => expect(suggestRoofType({ ...showcaseTarget(), source: 'overture', roofShape: shape })).toBe(type));
it('suggests a gable roof for eMapa code g only', () => {
  expect(suggestRoofType(showcaseTarget())).toBe('gable');
  expect(suggestRoofType({ ...showcaseTarget(), roofCode: null })).toBeNull();
  expect(suggestRoofType({ ...showcaseTarget(), source: 'drawn' })).toBeNull();
});
it('suggests an apartment building from 3 floors', () => {
  expect(suggestBuildingType({ ...showcaseTarget(), numFloors: 3 })).toBe('apartment_building');
  expect(suggestBuildingType({ ...showcaseTarget(), numFloors: 2 })).toBe('house');
  expect(suggestBuildingType({ ...showcaseTarget(), numFloors: null })).toBe('house');
});

// details-form.test.ts
const filled = (): DetailsForm => ({ ...emptyDetailsForm(showcaseTarget(), 30), roofType: 'gable', tiltDeg: 30,
  consumptionText: '5.000', connectionText: '11', phases: 3 });
it('builds the showcase request', () => {
  expect(toAssessRequest(filled(), showcaseTarget())).toEqual({
    building_id: null, emapa_building_id: 173393, polygon: showcaseTarget().polygon, roof_type: 'gable', tilt_deg: 30, aspect_deg: 54,
    consumption: { kind: 'kwh_year', value: 5000, values: null }, connection_kw: 11, phases: 3,
    has_discount: false, building_type: 'house',
    overrides: { kwp: null, price_per_kwp: null, usable_factor: null, panel_wp_per_m2: null },
  });
});
it('does not send the map aspect or a default tilt for a flat roof', () => {
  const form = detailsFormReducer(filled(), { type: 'resetTilt', defaultTiltSloped: 30 });
  const flat = detailsFormReducer(form, { type: 'roofType', value: 'flat', defaultTiltSloped: 30 });
  expect(toAssessRequest(flat, showcaseTarget())).toMatchObject({ roof_type: 'flat', tilt_deg: null, aspect_deg: null });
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
  expect(toAssessRequest(form, showcaseTarget())).toEqual(SHOWCASE_REQUEST);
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
- [ ] **Step 3: Implementiraj potpise iz Interfaces.** Pravila reducer-a: `roofType` — `flat` → `tiltDeg = tiltTouched ? tiltDeg : null`, `mono`/`gable` → `tiltDeg = tiltTouched ? tiltDeg : defaultTiltSloped`; `tilt` — `Math.round`, ograniči na 0–60, `tiltTouched = true`; `resetTilt` — `tiltTouched = false`, nagib kao za trenutni tip; `defaults` — postavi nagib samo kad je tip kosi, `!tiltTouched` i `tiltDeg === null`; `retarget` — `roofType = action.roofType ?? suggestRoofType(target)` (`roofType` je `roof_type` iz nacrta mape), nagib kao poslije `resetTilt`, `buildingType = suggestBuildingType(target)`, ostala polja ostaju. `toAssessRequest`: `aspect_deg = roofType === 'flat' ? null : target.aspectDeg`, `emapa_building_id = target.emapaId`, `building_id = target.buildingId`, `polygon = target.polygon`. Validacija nadjačavanja: `kwp`, `price_per_kwp`, `panel_wp_per_m2` prazno ili > 0; `usable_factor` prazno ili 1–100.
- [ ] **Step 4: Pokreni — PASS**.
- [ ] **Step 5: Commit** — `git add resources/js/features/assess && git commit -m "feat(assess-ui): roof target, details form model and session storage"`

---

### Task 4: Podaci — parametri, slanje procjene i učitavanje rezultata

**Files:**
- Create: `resources/js/features/assess/lib/parameters.ts`, `resources/js/features/assess/lib/submit.ts`, `resources/js/features/assess/lib/assessment.ts`
- Test: `resources/js/features/assess/lib/parameters.test.ts`, `submit.test.ts`, `assessment.test.ts`

**Interfaces:**
- Consumes: `apiGet`, `apiPost`, `ApiError` (`@/lib/api`); `useAssessmentStore`; `rememberAssessment`, `recallAssessment` (Task 3); Wayfinder `api.parameters`, `api.assess`, `api.assessments.show`.
- Produces:
  - `type ParameterIndex = { sources: Record<string, SourceInfo>; values: Record<string, number | null> }`
  - `indexParameters(response: ParametersResponse): ParameterIndex` — za svaki `response.parameters[i]`: `sources['param:<key>'] = item.source`, `values[key] = item.value`
  - `useParameters(): { index: ParameterIndex; status: 'loading' | 'ready' | 'failed' }` — jedan `apiGet` po učitavanju stranice (promise keširan na nivou modula, `resetParametersCache()` za testove); greška → prazan indeks i `failed`
  - `class AssessFailure extends Error { constructor(public kind: 'invalid' | 'throttled' | 'unavailable' | 'failed', message: string, public fieldErrors: Record<string, string> = {}) }` — `fieldErrors` = prva poruka po ključu iz `ApiError.errors` (Zahtjev 2)
  - `submitAssessment(request: AssessRequest): Promise<AssessResponse>` — `apiPost`; uspjeh → `useAssessmentStore.getState().setResult(result)` i `rememberAssessment(result)`; `ApiError` 422 → `invalid` sa porukom servera i `fieldErrors`, 429 → `throttled`, 503 → `unavailable`, ostalo i greška mreže → `failed`
  - `assessmentMeta(result: AssessResponse): { fetchedAt: string | null; stale: boolean; inputs: AssessRequest | null }`
  - `loadAssessment(id: string): Promise<AssessResponse | null>` — redom: `useAssessmentStore.result` sa istim `id`, `recallAssessment(id)`, `apiGet` na `api.assessments.show`; 404 → `null`; ostale greške → `AssessFailure('failed')`. Rezultat iz API-ja ide u store i sesiju.
  - `useAssessment(id: string): { status: 'loading' | 'ready' | 'not_found' | 'error'; assessment: AssessResponse | null; retry: () => void }`

- [ ] **Step 1: Napiši testove koji padaju** (`vi.mock('@/lib/api', async (orig) => ({ ...(await orig()), apiGet: vi.fn(), apiPost: vi.fn() }))`; prije svakog testa `useAssessmentStore.getState().reset()`, `sessionStorage.clear()`, `resetParametersCache()`)

```ts
// parameters.test.ts
import parameters from '@/fixtures/parameters.json';
it('indexes parameter sources and values', () => {
  const index = indexParameters(parameters as ParametersResponse);
  expect(index.sources['param:price_per_kwp'].needs_source).toBe(true);
  expect(index.values.default_tilt_sloped).toBe(30);
  expect(index.values.usable_factor).toBeNull();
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
  vi.mocked(apiPost).mockRejectedValueOnce(Object.assign(new ApiError(422, tooSmall), { errors: { 'consumption.value': [tooSmall, 'druga'] } }));
  await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({ kind: 'invalid', fieldErrors: { 'consumption.value': tooSmall } });
});

// assessment.test.ts
it('reads meta from the response', () => {
  expect(assessmentMeta(showcaseAssessment())).toEqual({ fetchedAt: '2026-12-04T09:45:49Z', stale: false, inputs: SHOWCASE_REQUEST });
});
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
- [ ] **Step 5: Commit** — `git add resources/js/features/assess/lib && git commit -m "feat(assess-ui): parameters index, assessment submit and loading"`

---

### Task 5: Sekcije forme Detalji krova

**Files:**
- Create: `resources/js/features/assess/components/{assess-stepper,assess-alert,source-mark}.tsx`
- Create: `resources/js/features/assess/components/details/{roof-type-picker,tilt-picker,consumption-field,connection-fields,household-fields,advanced-fields,roof-summary,roof-outline}.tsx`
- Create: `resources/js/features/assess/test-support/dom.ts`
- Test: `resources/js/features/assess/components/details/details-sections.test.tsx`

**Interfaces:**
- Consumes: Task 2 (`aspectLabel`, `arrowVector`, `outlinePath`, `formatInputNumber`), Task 3 (`RoofTarget`, `DetailsForm`, `DetailsErrors`, `copy`), Task 4 (`ParameterIndex`); `SourceBadge`, `ui/toggle-group`, `ui/slider`, `ui/button`; Wayfinder `map`.
- Produces (props):
  - `AssessStepper({ current }: { current: 2 | 3 })` — `Krov` je `Link` na `map.url()`; završeni koraci sa kvačicom; telefon prikazuje samo naziv trenutnog koraka
  - `AssessAlert({ tone, title, children, action }: { tone: 'error' | 'warning'; title: string; children: ReactNode; action?: { label: string; onClick: () => void } })` — `role="alert"` za `error`, `role="status"` za `warning`; boje `destructive-soft`/`warning-soft`
  - `SourceMark({ src, sources, pending }: { src: string; sources: Record<string, SourceInfo>; pending?: boolean })` — `SourceBadge` samo kad `sources[src]` postoji; `pending` daje `needs_source: true`
  - `RoofTypePicker({ value, onChange, error }: { value: RoofType | null; onChange(v: RoofType): void; error?: string })`
  - `TiltPicker({ roofType, value, touched, onChange, onReset }: { roofType: RoofType | null; value: number | null; touched: boolean; onChange(v: number): void; onReset(): void })`
  - `ConsumptionField({ kind, text, monthlyTexts, error, tariffsPending, onKind, onText, onMonth }: …)` — `tariffsPending` prikazuje napomenu `consumption.billPending` u režimu računa; u režimu računa uz napomenu ili `error` stoji dugme `Unesi u kWh` → `onKind('kwh_year')`, a poslije tog klika polje `Godišnja potrošnja` dobija fokus kad se prikaže
  - `ConnectionFields({ connectionText, phases, errors, onConnection, onPhases }: …)`
  - `HouseholdFields({ hasDiscount, buildingType, sources, onDiscount, onBuildingType }: …)` — „nepotvrđeno" uz popust preko `SourceMark src="param:discount_rate_a"`
  - `AdvancedFields({ texts, errors, index, onChange }: { texts: Record<OverrideKey, string>; errors: DetailsErrors; index: ParameterIndex; onChange(key: OverrideKey, value: string): void })`
  - `RoofSummary({ target, roofType, index }: { target: RoofTarget; roofType: RoofType | null; index: ParameterIndex })` i `RoofOutline({ outline, aspectDeg }: { outline: [number, number][] | null; aspectDeg: number | null })`
  - `installDomShims(): void` — `ResizeObserver`, `matchMedia` (bez reduced motion), `Element.prototype.hasPointerCapture`, `scrollIntoView`

Izgled po `detalji-krova-1440.png` / `-390.png`; kretanje po `MOTION.md` §3.3 (kartice: okvir i pozadina 150 ms, kvačica `scale 0,6 → 1`; klizač bez brojača).
- Tip krova i nagib su radio grupe od nativnih `<input type="radio">` u karticama (sličica kao inline SVG, naziv, opis); izabrana kartica `bg-sun-100`, okvir `ink-950`, kvačica.
- Nagib: kartice 10/20/30/40 + klizač (`ui/slider`, 0–60, korak 1, oznake 0°/15°/30°/45°/60°, `aria-label` = `tilt.slider`); vrijednost desno (`30°`, ili `tilt.flatAuto` / `tilt.slopedDefault` kad je `value === null`). Za ravan krov naslov i pomoć iz `tilt.flat*`, a kad je `touched` stoji dugme `Vrati na najbolji`.
- Segmenti (potrošnja, faze, popust) su `ui/toggle-group` `type="single"`; prazna vrijednost iz Radix-a se ignoriše.
- Unos broja: `<input inputMode="decimal">` sa jedinicom desno (`font-mono`), tekst se ne preformatira dok korisnik kuca. 12 mjeseci: mreža 4 × 3 (telefon 3 × 4), oznake `jan` … `dec`.
- Vrsta objekta je nativni `<select>` stilizovan kao u dizajnu.
- Napredno je zatvoreno dok se ne klikne; placeholder cijene je `formatInputNumber(index.values.price_per_kwp)`.
- `RoofSummary`: kartica sa `RoofOutline` gore (SVG 120 × 120 na desktopu, obris `fill-sun-200 stroke-sun-600`, strelica u pravcu `arrowVector`, `aria-label` `Krov gleda na {strana}`; bez obrisa samo strelica), redovi `Površina krova` (`formatNumber(area, 2)` m² + `SourceMark` `emapa` za eMapu, inače `voltis`; `null` → `računa se u procjeni`), `Najveća snaga krova` (uvijek `—` + `SourceMark src="param:panel_wp_per_m2"`), `Strana krova` (ravan → `jug · paneli na nosačima`; azimut poznat → `{strana} · {°}°` + `SourceMark src="voltis"`; nepoznat → `računa se u procjeni`) i link `Promijeni na mapi` (`map.url()`). Isječak 3D mape iz dizajna se ne pravi: mapa pripada toku `map`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeAll(installDomShims)`; render svake komponente sa `vi.fn()` povratnim pozivima)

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
  render(<AdvancedFields texts={{ kwp: '', price_per_kwp: '', usable_factor: '', panel_wp_per_m2: '' }} errors={{}} index={showcaseParameterIndex()} onChange={vi.fn()} />);
  expect(screen.queryByLabelText(/Cijena po kWp/)).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: /Napredno/ }));
  expect(screen.getByLabelText(/Cijena po kWp/)).toHaveAttribute('placeholder', '1.000');
});
it('summarises the showcase roof without inventing the max power', () => {
  render(<RoofSummary target={showcaseTarget()} roofType="gable" index={showcaseParameterIndex()} />);
  expect(screen.getByText('159,93')).toBeInTheDocument();
  expect(screen.getByText('jugozapad · 54°')).toBeInTheDocument();
  expect(screen.getByText('—')).toBeInTheDocument();
  expect(screen.getAllByText('nepotvrđeno').length).toBeGreaterThan(0);
  expect(screen.getByRole('img', { name: 'Krov gleda na jugozapad' })).toBeInTheDocument();
});
it('marks unknown area and flat orientation', () => {
  render(<RoofSummary target={{ ...showcaseTarget(), areaM2: null }} roofType="flat" index={showcaseParameterIndex()} />);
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
- Consumes: Task 3 (`roofTargetFromMap`, `roofTargetFromRequest`, `suggestRoofType`, `sameRoof`, `emptyDetailsForm`, `formFromRequest`, `detailsFormReducer`, `validateDetailsForm`, `toAssessRequest`, `toDraft`, sesija), Task 4 (`useParameters`, `submitAssessment`, `AssessFailure`), Task 5 (sve sekcije, `AssessStepper`, `AssessAlert`); `useMapStore`, `useAssessmentStore`; `router` i `Head` iz `@inertiajs/react`; Wayfinder `assess.result`, `map`.
- Produces:
  - `type StepState = 'done' | 'active' | 'pending'`
  - `useCalculatingSteps(active: boolean, finished: boolean): StepState[]` — 4 koraka; dok je `active`, svakih 800 ms sljedeći korak postaje aktivan, ali najdalje treći; posljednji se završava tek kad je `finished`. (`/api/assess` je jedan zahtjev, pa napredak prije odgovora prati vrijeme, a ne odgovore.)
  - `CalculatingView({ subtitle, steps }: { subtitle: string; steps: StepState[] })` — izgled `stanje-ucitavanje-*`: naslov `Računam procjenu…`, lista koraka (`aria-live="polite"`; ikone kvačica / spiner `sun-500` / isprekidan krug), skeleti hero kartice, 5 pločica i grafikona (pulsiranje `opacity 1 ↔ 0,55`, 1,2 s, samo `motion-safe`), napomena `Obično traje manje od 5 s.`
  - stranica `assess/details` (default export)

Ponašanje stranice:
1. Krov: `roofTargetFromMap(useMapStore selection, aspectDeg)`, inače `loadDetailsSession()?.target`, inače `roofTargetFromRequest(draft)` (povratak sa „Izmijeni podatke" bez mape i sesije). Nema krova → kartica `empty` sa dugmetom `Otvori mapu` (`map.url()`).
2. Forma: `useReducer(detailsFormReducer, …)`; početno stanje: sačuvana forma iz sesije za isti krov (`sameRoof`) ili bez sesije `emptyDetailsForm(target, …)`, pa preko nje `formFromRequest(draft, …)` — `roof_type` koji je mapa upisala u nacrt ima prednost nad `suggestRoofType`. Sačuvana forma za drugi krov → `retarget` sa `roofType: draft.roof_type ?? null` (podaci domaćinstva ostaju, ostala polja nacrta se ne primjenjuju). Kad stignu parametri, `defaults` sa `index.values.default_tilt_sloped`.
3. Svaka promjena: `setDraft(toDraft(form, target))` i `saveDetailsSession({ target, form })`.
4. „Izračunaj procjenu": `validateDetailsForm`; ima grešaka → poruke ispod polja i fokus na prvo neispravno polje, bez zahtjeva. Inače `submitAssessment(toAssessRequest(form, target))`; dugme je onemogućeno dok zahtjev traje (dupli klik = jedan zahtjev); umjesto forme `CalculatingView`. Uspjeh → svi koraci završeni, pa `router.visit(assess.result.url(result.id))`. Greška → forma se vraća sa istim vrijednostima i `AssessAlert tone="error"` iznad forme sa tekstom iz `failure.<kind>` i dugmetom `Pokušaj ponovo` (isti zahtjev). Izuzetak je 422 sa `fieldErrors['consumption.value']` (račun bez potvrđenih tarifa, premala potrošnja, nula): poruka servera doslovno ide kao greška polja potrošnje (`errors.consumption`), fokus na to polje, bez gornje poruke; u režimu računa uz nju stoji `Unesi u kWh`. Greška servera nestaje pri prvoj izmjeni potrošnje (vrsta, iznos ili mjesec). Bez Zahtjeva 2 (`fieldErrors` prazan) poruka 422 ide u gornju poruku `failure.invalid`.
5. `tariffsPending = index.values.energy_price_vt == null || index.values.energy_price_nt == null`.
6. Podnaslov stranice po `details.subtitle`; `CalculatingView` dobija `Parcela {broj}, {opština}` ili isti podnaslov. `<Head title="Detalji krova" />`.
7. Raspored: desktop dvije kolone (forma 708 px; desno ljepljiva kolona 380 px: `RoofSummary`, dugme `Izračunaj procjenu` `bg-sun-500` puna širina, napomena); telefon jedna kolona, `RoofSummary` i dugme ispod forme (`detalji-krova-390.png`).

- [ ] **Step 1: Napiši testove koji padaju** (`vi.mock('@/lib/api', …)`, `vi.mock('@inertiajs/react', async (orig) => ({ ...(await orig()), router: { visit: vi.fn() }, Head: () => null, Link: … }))`; `beforeEach`: `installDomShims()`, `sessionStorage.clear()`, store-ovi resetovani, `apiGet` za parametre vraća `parameters.json`)

```tsx
const selectShowcase = () => useMapStore.setState({ selection: { kind: 'building', building: emapa as BuildingAtResponse }, aspectDeg: 54 });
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
  expect(apiPost).toHaveBeenCalledWith(api.assess.url(), SHOWCASE_REQUEST);
  resolve(showcaseAssessment());
  await waitFor(() => expect(router.visit).toHaveBeenCalledWith(assess.result.url(showcaseAssessment().id)));
});
it('blocks submit with field errors and focuses the first one', () => {
  useMapStore.setState({ selection: { kind: 'drawn', polygon: SHOWCASE_REQUEST.polygon! }, aspectDeg: 54 });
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
  useMapStore.setState({ selection: { kind: 'building', building: overture as BuildingAtResponse }, aspectDeg: 10 });
  useAssessmentStore.setState({ draft: { building_id: (overture as BuildingAtResponse).building_id, emapa_building_id: null, polygon: null, roof_type: 'mono', aspect_deg: 10 } });
  const { unmount } = render(<Details />);
  expect(screen.getByRole('radio', { name: /Jednovodni/ })).toBeChecked();
  expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue('5.000');
  unmount(); sessionStorage.clear();
  selectShowcase();
  useAssessmentStore.setState({ draft: { building_id: null, emapa_building_id: 173393, polygon: SHOWCASE_REQUEST.polygon, roof_type: 'flat', aspect_deg: null } });
  render(<Details />);
  expect(screen.getByRole('radio', { name: /Ravan/ })).toBeChecked();
});
it('shows a 422 on consumption at the field and offers kWh', async () => {
  const t1 = 'Iznos računa još ne možemo pretvoriti u kWh jer tarife nijesu potvrđene. Unesi potrošnju u kWh.';
  selectShowcase();
  vi.mocked(apiPost).mockRejectedValueOnce(Object.assign(new ApiError(422, t1), { errors: { 'consumption.value': [t1] } }));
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
  expect(useAssessmentStore.getState().draft.consumption).toEqual({ kind: 'kwh_year', value: 5000, values: null });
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
- Create: `resources/js/features/assess/components/result/{recommendation-hero,stat-tiles,monthly-chart,rules-list,warnings-list}.tsx`
- Test: `resources/js/features/assess/lib/result-view.test.ts`, `resources/js/features/assess/components/result/result-sections.test.tsx`

**Interfaces:**
- Consumes: `AssessResponse`, `AssessRequest`; `formatNumber`; `aspectLabel` (Task 2); `RoofTarget` (Task 3); `SourceMark` (Task 5); `copy`.
- Produces:
  - `type RuleRow = AssessResponse['recommendation']['rules'][number]`
  - `ruleStatus(rule: RuleRow): 'fired' | 'not_fired' | 'pending'` (`true` / `false` / `null`)
  - `rulesForDisplay(rules: RuleRow[], expanded: boolean): RuleRow[]` — prošireno: sva, redom; skraćeno: R1, R2, R3 uvijek, ostala sa `fired !== false`, osim R9 koje se prikazuje samo kad je `false` (tada blokira paket; kad je `true`, isto kaže R10); redosljed kao u ulazu
  - `regimeChips(regime: AssessResponse['recommendation']['regime']): string[]`
  - `heroSummary(result: AssessResponse, inputs: AssessRequest | null): string` — po `result.heroText`; `(X kWh)` samo kad je `inputs.consumption.kind === 'kwh_year'`, `(Y kW)` kad postoji `inputs`
  - `type StatTile = { key: 'production' | 'investment' | 'savings' | 'payback' | 'co2'; label: string; value: number | null; decimals: number; unit: string; caption: string; src: string; pending: boolean }`
  - `buildStatTiles(result: AssessResponse): StatTile[]` — 5 pločica redom iz `result.tiles`; `pending = value === null`; cijena po kWp = `investment / production.kwp`; faktor CO₂ = `co2 / kwh_year` (2 decimale)
  - `monthlyBars(kwhMonth: number[]): { month: string; short: string; kwh: number }[]`
  - `packAction(result: AssessResponse): 'offer' | 'shared' | 'none'` — `pack_eligible && in_montenegro` → `offer`; inače R12 `fired === true` → `shared`; inače `none`
  - `describeRoof(result: AssessResponse, inputs: AssessRequest | null, target: RoofTarget | null): string` — podnaslov `result.header`
  - `useReducedMotionPreference(): boolean` (`lib/motion.ts`) — `useReducedMotion() ?? false` iz `motion`; sve komponente toka pitaju samo ovaj hook (testovi ga mockuju)
  - `CountUp({ value, decimals, durationMs }: { value: number; decimals: number; durationMs: number })` — vizuelno skriven konačan tekst (`formatNumber`) + `aria-hidden` animirani prikaz (`animate` iz `motion`, `--ease-out`); uz reduced motion odmah konačan
  - `RecommendationHero({ result, inputs })`, `StatTiles({ result })`, `MonthlyChart({ result })`, `RulesList({ result })`, `WarningsList({ warnings }: { warnings: string[] })`

Izgled po `procjena-1440.png` / `-390.png`, kretanje po `MOTION.md` §3.3:
- **Hero:** tamna kartica `bg-ink-950`, `rounded-xl`; lijevo nadnaslov (`font-mono`, uppercase), broj `CountUp` 800 ms (`font-display`, 72 px desktop / 56 px telefon), `kWp` u `sun-400`, `SourceMark` za `production.kwp.src`, napomena; desno čipovi (prvi `bg-sun-500 text-ink-950`, ostali `bg-ink-800 text-white`) i `heroSummary`. Stanja „bez preporučene snage" nema: premala potrošnja dolazi kao 422 na `consumption.value` (Task 6).
- **Pločice:** mreža 5 kolona (telefon 2, CO₂ preko cijele širine); naziv, broj (`CountUp` 600 ms ili `—` bez brojača), jedinica `font-mono`, opis, `SourceMark src pending`. Ulaze redom (`opacity`, `y 12 → 0`, razmak 60 ms). CO₂ je jedna vrijednost (odluka tima 4.12.2026), ne raspon iz dizajna.
- **Grafikon:** Recharts `BarChart` u `ResponsiveContainer` visine 280 px, stubići `fill-ink-900` sa zaobljenim vrhom, ose `font-mono` `ink-400`, Y oznake kroz `formatNumber`, tooltip `{kwh} kWh`; stubić je svoj oblik (`shape`) sa `motion.rect` (`scaleY 0 → 1` odozdo, 500 ms, razmak 25 ms; reduced motion bez animacije); `SourceMark src={production.kwh_month.src}`; vizuelno skrivena `<table>` sa 12 redova (mjesec, kWh) za čitače ekrana; napomena o obrascu samo kad je `packAction === 'offer'`.
- **Pravila:** kartica sa naslovom, redovi (čip ID: `bg-ink-950 text-white` za `fired`, inače `bg-ink-100`; naslov; objašnjenje; red osnova `font-mono` 11 px; status desno: kvačica `success`, trougao `warning`, isprekidan krug `ink-400`); redovi ulaze sa razmakom 50 ms; dugme proširenja ispod.
- **Upozorenja:** `AssessAlert tone="warning"` sa naslovom `Upozorenja` i listom; ne prikazuje se kad je lista prazna.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
// result-view.test.ts
const a = showcaseAssessment();
it('builds the five tiles of the showcase roof', () => {
  expect(buildStatTiles(a)).toEqual([
    { key: 'production', label: 'Godišnja proizvodnja', value: 4994, decimals: 0, unit: 'kWh', caption: '1.280 kWh po kWp panela', src: a.production.kwh_year.src, pending: false },
    { key: 'investment', label: 'Investicija', value: 3900, decimals: 0, unit: '€', caption: 'oko 1.000 €/kWp', src: a.economics.investment.src, pending: false },
    { key: 'savings', label: 'Godišnja ušteda', value: null, decimals: 0, unit: '€', caption: 'čeka potvrdu tarife', src: a.economics.savings_year.src, pending: true },
    { key: 'payback', label: 'Rok povrata', value: null, decimals: 1, unit: 'god.', caption: 'zavisi od uštede', src: a.economics.payback_years.src, pending: true },
    { key: 'co2', label: 'Ušteda CO₂', value: 4145, decimals: 0, unit: 'kg/god.', caption: 'faktor 0,83 kg po kWh', src: a.economics.co2_kg_year.src, pending: false },
  ]);
});
it('shows the design rules collapsed and all twelve expanded', () => {
  expect(rulesForDisplay(SHOWCASE_RULES, false).map((r) => r.id)).toEqual(['R1', 'R2', 'R3', 'R4', 'R10']);
  expect(rulesForDisplay(SHOWCASE_RULES, true)).toHaveLength(12);
  const refused = SHOWCASE_RULES.map((r) => (r.id === 'R9' ? { ...r, fired: false } : r.id === 'R10' ? { ...r, fired: false } : r));
  expect(rulesForDisplay(refused, false).map((r) => r.id)).toContain('R9');
  expect([true, false, null].map((fired) => ruleStatus({ ...SHOWCASE_RULES[0], fired }))).toEqual(['fired', 'not_fired', 'pending']);
});
it('writes the hero text like the design', () => {
  expect(heroSummary(a, SHOWCASE_REQUEST)).toBe('Ovoliki sistem godišnje proizvede otprilike koliko potrošiš (5.000 kWh) i manji je od tvoje priključne snage (11 kW). Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.');
  expect(heroSummary(a, null)).toBe('Ovoliki sistem godišnje proizvede otprilike koliko potrošiš i manji je od tvoje priključne snage. Važi neto mjerenje: višak ide u mrežu i računa ti se, a obračun je jednom godišnje.');
  const limited = showcaseAssessment({ recommendation: { rules: SHOWCASE_RULES.map((r) => (r.id === 'R3' ? { ...r, fired: true } : r)) } });
  expect(heroSummary(limited, SHOWCASE_REQUEST)).toMatch(/^Snaga je ograničena tvojom priključnom snagom \(11 kW\)\. /);
  const billing = showcaseAssessment({ recommendation: { regime: 'net_billing', rules: SHOWCASE_RULES.map((r) => (r.id === 'R5' ? { ...r, fired: true, explanation: 'Višak struje se obračunava po cijeni umanjenoj za 5 %; ide redovni postupak kod CEDIS-a.' } : r)) } });
  expect(heroSummary(billing, SHOWCASE_REQUEST)).toMatch(/Višak struje se obračunava po cijeni umanjenoj za 5 %; ide redovni postupak kod CEDIS-a\.$/);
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
  expect(describeRoof(a, SHOWCASE_REQUEST, showcaseTarget())).toBe(`Parcela 2090/144, K.O. ${showcaseTarget().parcel!.cadastralMunicipality} · dvovodni krov, nagib 30°, gleda na jugozapad`);
  expect(describeRoof(a, null, null)).toBe('Nagib 30°, gleda na jugozapad');
});
```

```tsx
// result-sections.test.tsx (beforeAll(installDomShims))
it('never shows zero for missing savings', () => {
  render(<StatTiles result={showcaseAssessment()} />);
  const savings = screen.getByText('Godišnja ušteda').closest('article')!;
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
  render(<RulesList result={showcaseAssessment()} />);
  expect(screen.getByText('Zašto 3,9 kWp?')).toBeInTheDocument();
  expect(screen.getAllByRole('listitem')).toHaveLength(5);
  expect(screen.getByText('čeka parametar', { selector: '[data-status]' })).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Prikaži svih 12 pravila' }));
  expect(screen.getAllByRole('listitem')).toHaveLength(12);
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
- Consumes: Task 4 (`useAssessment`, `assessmentMeta`, `submitAssessment`, `AssessFailure`), Task 3 (`loadDetailsSession`, `sameRoof`, `roofTargetFromRequest`), Task 2 (`formatDateTime`), Task 7 (sve sekcije, `describeRoof`, `packAction`); `usePage().props.auth.user`; `apiPost`; `useAssessmentStore.setDraft`; Wayfinder `assess.details`, `assess.result`, `pack`, `login`, `roofs.show`, `map`, `api.roofs.store`.
- Produces:
  - `AssessmentHeader({ result, meta, target, onEdit }: { result: AssessResponse; meta: ReturnType<typeof assessmentMeta>; target: RoofTarget | null; onEdit(): void })` — sličica `roof-thumb.jpg` (120 × 92, `rounded-lg`, `alt=""`), nadnaslov sa `formatDateTime(meta.fetchedAt)` (bez vremena → samo `Procjena`), naslov, `describeRoof`, dugme `Izmijeni podatke`
  - `StaleBanner({ fetchedAt, onRetry }: { fetchedAt: string | null; onRetry: (() => void) | null })` — `AssessAlert tone="warning"`, tekst `result.stale`
  - `NextSteps({ result, isLoggedIn }: { result: AssessResponse; isLoggedIn: boolean })` — kartica „Sačuvaj i prati": gost → `Link` na `login.url({ query: { assessment: result.id } })` (dalje — email, potvrda prijave, čuvanje krova i `/moj-krov` — vodi `auth-roofs`); prijavljen → `apiPost(api.roofs.store.url(), { assessment_id: result.id })` pa `router.visit(roofs.show.url(roof.id))` (dugme `Čuvam…` dok traje; greška → tekst `result.next.saveError`); kartica dokumentacije po `packAction`: `offer` → `Link` na `pack.url(result.id)`, `shared` → objašnjenje R12 bez dugmeta, `none` → nema kartice
  - stranica `assess/result` (default export)
  - `features/assess/index.ts` — javni API za tok `chat`: `submitAssessment`, `AssessFailure`, `roofTargetFromMap`, `toAssessRequest`, `emptyDetailsForm`, `parseLocaleNumber`, `rulesForDisplay`, `ruleStatus`, `buildStatTiles`, `RulesList`, `StatTiles`, `RecommendationHero`, `MonthlyChart` i tipovi `RoofTarget`, `DetailsForm`

Ponašanje stranice:
1. `useAssessment(props.assessment)`: `loading` → skelet kao u `CalculatingView` bez liste koraka; `not_found` → kartica `result.notFound` sa dugmetom `Nova procjena` (`map.url()`); `error` → `AssessAlert tone="error"` (`failure.failed`) sa `Pokušaj ponovo` = `retry`.
2. `ready`: `AssessStepper current={3}`, `StaleBanner` kad `meta.stale` (retry = `submitAssessment(meta.inputs)` pa `router.visit(assess.result.url(novi.id))`; bez `inputs` → `onRetry = null`), `AssessmentHeader`, `RecommendationHero`, `WarningsList`, `StatTiles`, red sa `MonthlyChart` (7/12) i `RulesList` (5/12), `NextSteps`. Telefon: jedna kolona redom kao na `procjena-390.png`.
3. Krov za podnaslov: `loadDetailsSession()?.target` kad odgovara `meta.inputs` (`sameRoof` sa `roofTargetFromRequest(meta.inputs)`), inače `null`.
4. `Izmijeni podatke`: `setDraft(meta.inputs ?? useAssessmentStore.getState().draft)`, pa `router.visit(assess.details.url())`.
5. `<Head title="Procjena za tvoj krov" />`.
6. `roof-thumb.jpg`: isječak `docs/design/kadrovi/kadar-6-zelena-agenda-390.jpg` (kuća sa panelima, naš kadar), 240 × 184 px, JPEG ≤ 30 KB: `sips -c <visina> <širina> --cropOffset <y> <x> … && sips -Z 240 …`; uvoz kroz Vite (`import thumb from '../assets/roof-thumb.jpg'`).

- [ ] **Step 1: Napiši testove koji padaju** (mockovi kao u Task 6, plus `usePage: vi.fn(() => ({ props: { auth: { user: null } } }))`)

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
  useAssessmentStore.getState().setResult(showcaseAssessment({ roof: { in_montenegro: false }, recommendation: { pack_eligible: false } }));
  render(<Result assessment={id} />);
  expect(screen.queryByRole('link', { name: /Pripremi dokumentaciju/ })).toBeNull();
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
it('goes back to the details with the inputs', () => {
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
    aspectDeg: 54, areaM2: 159.93, numFloors: null, roofShape: null,
    parcel: { parcelNo: '2090/144', cadastralMunicipality: 'Podgorica III', municipality: 'Podgorica' }, sources: {} } }))
  ```
  pa osvježi. Uporedi sa `detalji-krova-1440.png` i `-390.png` (širine 1440 i 390), popuni primjer unosa (Dvovodni, 30°, 5.000 kWh, 11 kW, Trofazni, Ne, Porodična kuća), pošalji i uporedi stanje učitavanja i rezultat sa `stanje-ucitavanje-*` i `procjena-*`. Provjeri i `prefers-reduced-motion` (DevTools → Rendering). Ako `/procjena/{id}` koristi vezivanje modela i vrati 404 nad primjerom, rezultat se vizuelno provjerava u Fazi C; zabilježi to u izvještaju. Ako agent nema pregledač, ovaj korak preskoči i navedi ga u poruci orkestratoru. Na kraju `npm run build` bez `VITE_USE_FIXTURES`.
- [ ] **Step 3:** `php artisan test --compact` → sve PASS ili SKIPPED (kontrolni `serves every Inertia page` prolazi za `/procjena` i `/procjena/{assessment}`).
- [ ] **Step 4:** `vendor/bin/pint --dirty --format agent` i `vendor/bin/phpstan analyse` → bez grešaka (tok ne mijenja PHP).
- [ ] **Step 5:** `npm run types:check`, `npm run test`, `npm run build` → prolaze; ako postoji skripta `check`, `npm run check` → bez nalaza u fajlovima toka.
- [ ] **Step 6:** `git diff --name-only faza-a...HEAD` → samo `resources/js/pages/assess/**`, `resources/js/features/assess/**` i eventualni redovi iz Step 1.
- [ ] **Step 7: Commit** (samo ako je Step 1 nešto promijenio) — `git commit -am "test(assess-ui): enable stream contract checks"`
- [ ] **Step 8:** `hc send t151 "tok assess-ui: gotovo, stream/assess-ui, /procjena i /procjena/{id} po dizajnu (forma, učitavanje, 503/429, zastarjelo, pravila, grafikon, sljedeći koraci); javni API za chat u features/assess/index.ts; zahtjevi ugovora 1–2 (inputs, ApiError.errors): <primijenjeni/odbijeni>; vizuelna provjera: <urađena/Faza C>"`
