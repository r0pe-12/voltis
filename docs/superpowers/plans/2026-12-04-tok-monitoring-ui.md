# Tok `monitoring-ui` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Napraviti stranice `/moj-krov`, `/moj-krov/{roof}` i `/moj-krov/{roof}/unos` po dizajnu (`moj-krov-*`, `unos-proizvodnje-*`, `stanje-prazno-*`, stanje „izvor nedostupan" za Moj krov): satna prognoza sa najboljim satima, dnevni grafikon očekivano / izmjereno / stvarno, faktor k, svježina podataka, unos jednog dana i CSV — oba sa pregledom prije upisa — i brisanje krova i naloga sa potvrdom.

**Architecture:** Stranice u `resources/js/pages/monitoring/` su tanke: učitaju podatke preko `@/lib/api` (Faza A; u razvoju radi nad primjerima iz `resources/js/fixtures/`) i slažu komponente iz `resources/js/features/monitoring/`. Sva logika koja odlučuje šta se crta (opseg sati, najbolji sati, linija „sada", dan u toku, dani bez unosa, svježina, stanje kalibracije, sažetak CSV pregleda, raščlanjivanje broja) živi u čistim TS funkcijama sa vitest testovima; komponente samo prikazuju rezultat i imaju testove teksta (Testing Library, jsdom). Grafikoni su Recharts, animacije `motion` po `docs/design/MOTION.md` §3.4.

**Tech Stack:** React 19, TypeScript, Inertia 3, Wayfinder, Tailwind v4 (tokeni iz Faze A), shadcn (`@/components/ui`), Recharts, `motion`, vitest + jsdom + `@testing-library/react` + `@testing-library/jest-dom` (setup Faze A: `resources/js/test/setup.ts`).

**Spec:** `docs/SPEC.md` §6.5, §9 (brisanje naloga i krovova), §10, §12.1 (ekrani 4 i 5), FR-8–14, NFR-1, NFR-3, NFR-4; odluke pregleda `docs/superpowers/plans/review/2026-12-04-odluke.md` (red `monitoring-ui`: M14, M16, FR-12, MINOR) i konačni Prilog A plana `auth-roofs` (uključujući brisanje krova i naloga, Global Constraints tog plana); `docs/superpowers/specs/2026-12-04-voltis-design.md` §4, §6.1, §6.3, §10, §13; plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 9 (rute, stranice, primjeri) i Task 10 (`lib/api.ts`, `contracts.ts`, `SourceBadge`, store-ovi, tokeni); oblik odgovora: Prilog A plana `2026-12-04-tok-auth-roofs.md` (`roof.json`, `roofs.json`) i ZIU-1 plana `2026-12-04-tok-monitoring-api.md` (`forecast.json`, `daily.json`, `production-preview.json`, `ProductionRequest`); dizajn `docs/design/export/{moj-krov-1440,moj-krov-390,moj-krov-varijanta-primjer-1440,unos-proizvodnje-1440,unos-proizvodnje-390,stanje-prazno-1440,stanje-prazno-390,stanje-izvor-nedostupan-1440,ds-komponente}.png`, `docs/design/MOTION.md` §1, §3.4, §4, `docs/design/tokens.json`, `docs/design/data/real-data.json` (`roof`, `monitoring`).

## Ugovor koji tok koristi (bez zahtjeva za izmjenu)

Oblik je zaključan u Fazi A Task 9 Step 2 po planovima `auth-roofs` (Prilog A) i `monitoring-api` (ZIU-1). Tok ga samo čita; ono što ugovor nema, rješava u UI-ju (vidi Odluke):

| Primjer / tip | Šta tok uzima |
|---|---|
| `roof.json` / `RoofResponse` | `id`, `label`, `roof_type`, `kwp`, `tilt_deg`, `aspect_deg` (sva tri `Sourced`), `forecast_fetched_at`, `satellite_fetched_at`, `assessment?.id` (dugme „Dokumentacija"), `sources` |
| `roofs.json` / `RoofsResponse` | `roofs[]` sa istim poljima za kartice, `sources` (jedan rječnik za cijelu listu) |
| `forecast.json` / `ForecastResponse` | `refreshed_at.forecast`, `calibration_k`, `days[]` (`day`, `total_kwh`, `best_hours {start, end, kwh}`, `hours[] {start, kwh}` — `start` je **početak** sata u UTC; sati nemaju svoj `src`, sloj im je `total_kwh.src` tog dana), `sources` |
| `daily.json` / `DailyResponse` | `days[]` (`day`, `expected_kwh` bez k, `measured_kwh`, `actual_kwh`, `in_progress`, `measured_until`), `layers.{expected,measured,actual}.src`, puni blok `calibration` (`k`, `deviation_before_pct`, `deviation_after_pct`, `window_days`, `usable_days`, `min_days`, `k_min`, `k_max`), `sources`; bez `from`/`to` vraća 14 dana zaključno sa sjutra |
| `production-preview.json` / `ProductionPreviewResponse`, `ProductionRequest` | `rows[]` (`line`, `input`, `day`, `kwh`, `status` `new`\|`replace`\|`unchanged`\|`error`, `previous_kwh`, `error`), `summary {new, replace, unchanged, error}`, `written`; zahtjev `{day, kwh, dry_run}` ili `{csv, dry_run}` (`dry_run` podrazumijevano `true`; `csv` najviše 65.536 znakova) |
| `DELETE /api/roofs/{roof}` (`api.roofs.destroy`), `DELETE /api/account` (`api.account.destroy`) | tok `auth-roofs`: 204 bez tijela; krov sa naslovne strane i nalog koji ga ima → 403 sa porukom („Krov sa naslovne strane se ne može obrisati.", „Nalog koji čuva krov sa naslovne strane se ne može obrisati."); brisanje naloga odjavljuje korisnika |
| `ApiError` (`@/lib/api`) | `constructor(status: number, message: string, errors: Record<string, string[]> = {})` (Faza A) |

Vrijednosti primjera (krov `id` 8, 2090/144; trenutak `2026-12-04T09:45:49Z` = 10:45 lokalno) su iz `real-data.json`; CSV primjer je `resources/js/fixtures/production.request.json` (tekst iz plana `monitoring-api`, Task 6; konstante `DESIGN_CSV` nema — odluka N9; 13 redova, 21.11.–3.12.; 23.11. zamjena 3,2 → 3,0; 27.11. `empty_value`). Primjeri `roof.json`/`roofs.json` su konačni Prilog A plana `auth-roofs` i nose **stvarni ishod**: krov 8 je tek sačuvan (posao još nije radio: `forecast_fetched_at`/`satellite_fetched_at` `null`), nagib `param:default_tilt_sloped`, strana `voltis` (korisnik ih nije dirao), kWp `rules`; `roofs.json` ima dva krova — 8 i demo krov 9 „Skupština Crne Gore, Podgorica" (ravan, bez procjene, `kwh_year: null`, izvori `voltis`, `forecast_fetched_at`/`satellite_fetched_at` `null` — odluka N1). Nijedan krov iz primjera nije „osvježen": testovi kojima treba osvježen krov koriste `syncedRoof` iz `test-utils.tsx` (Task 2); test sa jednim krovom koristi `roofs: [roofsFixture.roofs[0]]`.

## Odluke ovog plana

- **Sat se označava početkom** (ugovor): stubić „11" je 11:00–12:00 lokalno, a najbolji sati za stvarne podatke su „11–14 h", ne „12–14 h" kao u dizajnu (dizajn je uzeo Open-Meteo krajeve sati).
- **„Zastarjelo"**: ugovor nema zastavicu, pa UI smatra sloj zastarjelim kad je njegov `*_fetched_at` / `refreshed_at` stariji od 120 min (posao radi svakog sata u :25 — dva propuštena pokretanja). Konstanta `STALE_AFTER_MINUTES = 120` u `features/monitoring/freshness.ts`; to je pravilo prikaza, ne tarifa ni faktor.
- **„noćas u 03:00"**: ugovor nema vrijeme sljedećeg računa; tekst prati raspored `RecalibrateRoofs` iz Faze A Task 8 (`0 3 * * *`, `Europe/Podgorica`), koji se uvijek čita kao „noćas". Jedna konstanta `CALIBRATION_RUN_TEXT = 'noćas u 03:00'`.
- **Linija „stvarno" se prekida gdje nema unosa** (`connectNulls={false}`). Varijanta dizajna spaja 26.11. i 28.11., što crta vrijednost koje nema (SPEC §0.3). Isto za ostale linije.
- **Opseg 14/30 dana** = posljednjih 14/30 lokalnih dana zaključno sa sjutra; svaki datum opsega ima tačku na osi, i kad nema podataka.
- **`/moj-krov`:** 0 krovova → prazno stanje; 1 → `router.visit` na taj krov (`replace`); 2+ → lista kartica (dizajn nema listu, a demo korisnik ima 8 krovova). Kad stranica nosi flash `warning` (tok `auth-roofs`: „Prijava je uspjela, ali krov iz procjene nije sačuvan. …"), poruka se prikaže i nema automatskog preusmjerenja.
- **Podnaslov krova** nema mjesto („kod ugla …") — ugovor ga nema, a `label` je naslov.
- **Slike:** sličica krova je isječak iz `docs/design/export/moj-krov-1440.png` (jedina kopija te slike van `voltis.pen`), ista za sve krovove; slika praznog stanja je `docs/design/generated-3.png` (obje „naš rad", `docs/design/ASSETS.md` §2).
- **Izvor ne odgovara:** raspored ostaje isti; žuta poruka iznad, čip sa žutom tačkom, na kartici prognoze oznaka „Zastarjelo" i stubići na 50 %. „Pokušaj sada" ponovo učitava podatke (UI ne može pokrenuti posao).
- **Osvježavanje:** krov i prognoza se ponovo učitavaju na 10 min dok je kartica pregledača vidljiva; kad se `fetched_at` promijeni, tačka čipa jednom pulsira (MOTION §3.4).
- **I jedan dan ide kroz pregled prije upisa** (FR-12, SPEC §10, §12.1): „Pregledaj unos" šalje `dry_run: true` i prikazuje red pregleda (datum, kWh, stanje istim tekstom kao CSV); tek „Upiši dan" šalje isti dan sa `dry_run: false`. Red `unchanged` ili `error` daje poruku i nema dugmeta za upis; izmjena datuma ili broja briše pregled. Kad taj dan već ima unos, ispod polja piše „Već uneseno: 3,2 kWh. Novi unos ga zamjenjuje.". Dizajn ima samo dugme „Upiši dan" — međustanje pregleda je dodato u istoj kartici, izgledom kao red CSV pregleda. CSV takođe ide kroz pregled (`dry_run: true`), pa upis.
- **Brisanje krova i naloga je na ekranu Moj krov** (odluka orkestratora M16; SPEC §9, §10): sekcija „Brisanje podataka" na dnu `/moj-krov/{roof}` („Obriši ovaj krov", „Obriši nalog") i na `/moj-krov` kad se prikazuje lista ili prazno stanje (samo „Obriši nalog"). Svako brisanje traži potvrdu u dijalogu; poslije brisanja krova → `/moj-krov`, poslije brisanja naloga → `/`. Odjava je u meniju korisnika u zaglavlju (Faza A), ovaj tok je ne pravi. Dizajn nema ovu sekciju; izgled iz tokena i shadcn `Dialog`/`Button`.
- **Značka izvora uz svaki broj iz izvora** (FR-14, odluka M14): vidi Global Constraints. Brojevi koje korisnik upravo upisuje (polje unosa, redovi CSV pregleda, „zamjenjuje raniji unos (3,2 kWh)") i brojači („Upisano 13 dana", „uneseno 0 od 14 dana" — dio „0") nemaju značku: to je sam unos, ne podatak iz izvora.
- **Sažet CSV pregled:** prikazuju se svi redovi sa greškom ili izmjenom i prvi ostali redovi do ukupno 5, redom iz fajla; „… još N redova" otvara sve. Veličinu fajla provjerava server (422 sa porukom), UI je samo prikaže.
- **Datumi iz Faze A** (odluka N8): `formatDayMonth` („4.12.") i `formatDate` („3.12.2026.") iz `@/lib/format` — bez razmaka, kao dizajn, u `Europe/Podgorica`; primaju i trenutak (`…Z`) i dan (`YYYY-MM-DD`). Tok nema svoje formatere datuma; `features/monitoring/format.ts` ima samo sate, brojeve, dane opsega i množinu.

## Dopuna orkestratora (4.12., poslije ispravki monitoring-api)

- `daily.json` je odgovor za 2026-11-19 … 2026-12-05: 17 dana, `days[15]` je danas (Task 1 provjera očekuje `d.days.length` 17).
- `forecast.json` ima i treći dan sa `null` poljima (primjer za ugovorni helper); API i dalje vraća 2 dana — prikaz koristi samo `days[0]` i `days[1]`.

## Global Constraints

- Tok mijenja **samo** `resources/js/pages/monitoring/` i `resources/js/features/monitoring/`. Imena stranica `monitoring/index`, `monitoring/show`, `monitoring/production` se ne mijenjaju (kontrolni test Faze A ih traži). Testovi stoje u `resources/js/features/monitoring/` (nikad u `pages/`, da ih Inertia ne pokupi kao stranice).
- Ne mijenja `package.json`, `resources/js/{types,fixtures,stores,lib,components,layouts}/`, `resources/css/app.css`, rute ni PHP. Nove biblioteke se ne dodaju.
- Tekst za korisnike na crnogorskom (ijekavica); tačni tekstovi su u koracima. Stručni pojam „faktor k" stoji samo uz objašnjenje (SPEC §12.1, dizajn spec §12.2).
- „Nema konstanti u kodu" (SPEC §0.4): 14 dana i granice 0,6–1,1 dolaze iz `daily.calibration` (`min_days`, `k_min`, `k_max`), nikad iz koda.
- „Nema izmišljenih vrijednosti" (SPEC §0.3): `null` se prikazuje kao „—" ili stanje, nikad kao 0; linije se ne spajaju preko praznih dana.
- **Svaki broj iz izvora ima `<SourceBadge src sources>`** (FR-14), i gdje ga dizajn nema:
  - podnaslov krova (zaglavlje i kartica liste): kWp (`kwp.src`), nagib (`tilt_deg.src`), strana (`aspect_deg.src`), `sources` krova / liste;
  - satna prognoza: stubići (`total_kwh.src` izabranog dana, uz jedinicu „kWh po satu"; kad je `calibration_k.value !== null` i `calibration_k.src`), ukupno danas/sjutra (`total_kwh.src`);
  - dnevni grafikon: svaki sloj u legendi (`daily.layers.expected|measured|actual.src`), napomena o danu u toku (`layers.measured.src`);
  - kalibracija: k (`calibration.k.src`), odstupanje prije/poslije (`deviation_before_pct.src`, `deviation_after_pct.src`), prozor u danima (`calibration.k.src` — `window_days` nema svoj `src`, računa ga isti posao), granice (`k_min.src`, `k_max.src`), potrebni dani (`min_days.src`);
  - unos jednog dana: očekivano/izmjereno (`layers.expected.src`, `layers.measured.src`), „Već uneseno" (`layers.actual.src`).
  Komponentni testovi zamjenjuju `SourceBadge` sa `sourceBadgeMock` (Task 2) i provjeravaju `data-src` svake značke; sam izgled značke testira Faza A.
- Vrijeme: API daje UTC; sve oznake, „danas", „sjutra" i „sada" se računaju u `Europe/Podgorica` preko `Intl` sa `timeZone`, nikad iz vremenske zone pregledača (dizajn spec §4).
- Brojevi `sr-Latn-ME` (9,95; 1.280). Boje samo iz tokena (Tailwind klase iz Faze A; u Recharts-u `var(--color-…)`), bez heks vrijednosti u kodu.
- Linkovi i API putanje samo preko Wayfinder-a: stranice `@/routes/roofs` (`index`, `show`, `production`), `@/routes` (`map`, `login`, `pack`, `home`); API `@/routes/api/roofs` (`index`, `show`, `forecast`, `daily`, `production`, `destroy`), `@/routes/api/account` (`destroy`).
- Testovi: jest-dom matcher-i, `afterEach(cleanup)` i jsdom dodaci (`ResizeObserver`, `IntersectionObserver`, `matchMedia`, pointer capture, `scrollIntoView`) dolaze iz `resources/js/test/setup.ts` Faze A — tok ih ne pravi i ne poziva `cleanup` sam. Store-ovi i `ApiError` po potpisima Faze A Task 10 (`useChatStore`: `open` početno `false`, `setOpen`, `reset`; `ApiError(status, message, errors = {})`).
- Animacije po MOTION §3.4 samo nad `opacity`/`transform`/`pathLength`; uz `prefers-reduced-motion` (`useReducedMotion()` iz `motion/react`) krajnje stanje odmah, Recharts `isAnimationActive={false}`.
- Raspored: sadržaj `max-w-[1120px]`, na 1440 px kao `moj-krov-1440.png`; na 390 px kao `*-390.png` (jedna kolona, bez sličice, bez dugmeta „Dokumentacija" u zaglavlju, glavno dugme preko cijele širine).

## Review Focus

1. **Pregledač u drugoj vremenskoj zoni ili ponoć u Podgorici** (npr. 23:30 UTC = 00:30 sjutradan lokalno) — „danas", opseg dana i oznake sati moraju biti po `Europe/Podgorica`. → testovi u Task 2 i Task 4.
2. **Novi krov bez ijednog podatka** (`*_fetched_at: null`, prazni `hours`, dani sa svim `null`) — bez `NaN`, bez praznog grafikona bez objašnjenja; čipovi „čeka prvo povlačenje". → testovi u Task 3 i Task 6.
3. **Unos sa decimalnim zarezom** („3,2", „ 10,84 ", „1.234,5") — korisnik u CG piše zarez; dvosmislen unos se odbija porukom, ne tumači. → test u Task 8.
4. **Istekla sesija ili tuđi krov** (API 401 / 404) — 401 vodi na `/prijava`, 404 prikazuje „Ovaj krov ne postoji ili nije tvoj." umjesto beskonačnog skeleta. → testovi u Task 6.
5. **Dvostruki klik na „Pregledaj", „Upiši" ili „Da, obriši"** — samo jedan zahtjev; dugme je onemogućeno dok zahtjev traje. → testovi u Task 8, Task 9 i Task 10.
6. **Upis bez pregleda ili brisanje bez potvrde** — nijedan `dry_run: false` prije prikazanog pregleda, nijedan `DELETE` prije potvrde u dijalogu; odbijeno brisanje (403 za krov sa naslovne strane) ostavlja dijalog otvoren sa porukom servera. → testovi u Task 8 i Task 10.

---

### Task 1: Provjera okruženja toka

**Files:** – (samo provjera)

- [ ] **Step 1: Grana i stanje** — `git branch --show-current` = `stream/monitoring-ui`; `git merge-base --is-ancestor faza-a HEAD && echo faza-a-ok`; `git status --short` prazno.
- [ ] **Step 2: Testovi Faze A** — `php artisan test --compact` → sve PASS ili SKIPPED (`tok: …`).
- [ ] **Step 3: Wayfinder** — `php artisan wayfinder:generate --with-form --no-interaction`, pa `grep -cE "export const (index|show|forecast|daily|production|destroy) " resources/js/routes/api/roofs/index.ts` → `6`; `grep -cE "export const destroy " resources/js/routes/api/account/index.ts` → `1`; `grep -cE "export const (index|show|production) " resources/js/routes/roofs/index.ts` → `3`; `grep -cE "export const (map|login|pack|home) " resources/js/routes/index.ts` → `4`.
- [ ] **Step 4: Frontend** — `npm run test`, `npm run types:check`, `npm run build` prolaze; `ls resources/js/test/setup.ts` postoji i `grep -c "jest-dom" resources/js/test/setup.ts` ≥ `1`.
- [ ] **Step 5: Ugovor je kakav plan očekuje**

```bash
for t in RoofResponse RoofsResponse ForecastResponse DailyResponse ProductionPreviewResponse ProductionRequest; do
  grep -qE "\b(type|interface) $t\b" resources/js/types/contracts.ts && echo ok || echo "nema $t"
done   # 6 × ok (svejedno je da li je type ili interface)
grep -E "constructor\(" resources/js/lib/api.ts   # (status: number, message: string, errors … = {})
node -e '
const j=(f)=>require("./resources/js/fixtures/"+f+".json");
const f=j("forecast"),d=j("daily"),p=j("production-preview"),r=j("roof"),rs=j("roofs");
console.log(f.days[0].day,f.days[0].hours.length,f.days[0].best_hours.start,d.days.length,d.days[15].measured_until,d.calibration.min_days.value,d.layers.actual.src,p.rows.length,p.summary.new,r.id,r.kwp.src,r.tilt_deg.src,r.aspect_deg.src,r.forecast_fetched_at,r.assessment.id,rs.roofs.length,rs.roofs[1].id,rs.roofs[1].kwh_year,rs.roofs[1].forecast_fetched_at)'
# 2026-12-04 24 2026-12-04T10:00:00Z 17 2026-12-04T09:00:00Z 14 user 13 11 8 rules param:default_tilt_sloped voltis null 0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61 2 9 null null
```

Ako bilo šta odstupa: **stani** i `hc send t151 "tok monitoring-ui: primjeri se razlikuju od plana (<šta>), čekam odluku"`.

- [ ] **Step 6: Ljušture** — `ls resources/js/pages/monitoring/{index,show,production}.tsx`; zapiši kako ljuštura dobija layout (npr. `Page.layout` ili rješavač u `app.tsx`) i zadrži isti mehanizam u svim zadacima. Prop stranice je parametar rute `roof` (broj ili string; u kodu uvijek `Number(roof)`).

---

### Task 2: Formatiranje, lokalno vrijeme i test pomoćnik

**Files:**
- Create: `resources/js/features/monitoring/format.ts`
- Create: `resources/js/features/monitoring/types.ts`
- Create: `resources/js/features/monitoring/test-utils.tsx`
- Test: `resources/js/features/monitoring/format.test.ts`

**Interfaces:**
- Produces (`format.ts`, sve u `Europe/Podgorica`, brojevi `sr-Latn-ME`):
  - `formatDecimal(value: number, minFractionDigits: number, maxFractionDigits: number): string`
  - `kwhText(value: number | null): string` — `formatDecimal(v, 0, 2) + ' kWh'`, `null` → `'—'`
  - `localDate(at: Date): string` (`YYYY-MM-DD`); `addDays(date: string, days: number): string`
  - `instantTime(iso: string): string` (`'10:45'`); `instantHour(iso: string): string` (`'11'`). Datumi nijesu ovdje: `formatDayMonth`/`formatDate` iz `@/lib/format` (Faza A, odluka N8).
  - `plural(n: number, forms: { one: string; few: string; other: string }): string` — `Intl.PluralRules('sr-Latn-ME')`, vraća samo oblik riječi
  - `aspectLabel(aspectDeg: number): string` — sektor `Math.floor((aspect + 22.5) / 45)` (mod 8) → `jug, jugozapad, zapad, sjeverozapad, sjever, sjeveroistok, istok, jugoistok`
  - `roofFactParts(roof: RoofFacts): { kwp: string; shape: string; aspect: string | null }` — dijelovi podnaslova krova, svaki se prikazuje sa svojom značkom izvora (Task 6)
- Produces (`types.ts`): `ResourceState<T> = { data: T | null; error: Error | null; loading: boolean; reload: () => void }`; `DailyRangeDays = 14 | 30`; aliasi nad tipovima Faze A: `ForecastDay = ForecastResponse['days'][number]`, `DailyDay = DailyResponse['days'][number]`, `DailyCalibration = DailyResponse['calibration']`, `PreviewRow = ProductionPreviewResponse['rows'][number]`, `RoofSummary = RoofsResponse['roofs'][number]`, `RoofFacts = Pick<RoofResponse, 'kwp' | 'roof_type' | 'tilt_deg' | 'aspect_deg'>`, `RoofHeading = Pick<RoofResponse, 'id' | 'label' | 'kwp' | 'roof_type' | 'tilt_deg' | 'aspect_deg'>` — i `RoofResponse` i `RoofSummary` se mogu dodijeliti ovim tipovima (zajednička polja), pa ih koriste i zaglavlje (`Show` šalje `RoofResponse`) i kartica liste (`RoofSummary`).
- Produces (`test-utils.tsx`): `NOW = new Date('2026-12-04T09:45:49Z')`; `fixNow(at?: Date): void` (`vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime`); `inertiaModuleMock` (`Link` → `<a href>`, `Head` → `null`, `router: { visit: vi.fn() }`, `usePage: vi.fn(() => ({ url: '/moj-krov', props: {}, flash: {} }))`); `sourceBadgeMock` (`{ SourceBadge: ({ src }: { src: string }) => <span data-testid="source-badge" data-src={src} /> }`, za `vi.mock('@/components/source-badge', async () => (await import('./test-utils')).sourceBadgeMock)`); `badgeSources(root: HTMLElement = document.body): string[]` — `data-src` svih znački ispod `root`, redom u DOM-u; `mockApiGet(byPath: Record<string, unknown>): void` (vrijednost tipa `Error` se baca); `apiError(status: number, message: string): ApiError` = `new ApiError(status, message)` (potpis Faze A: `constructor(status, message, errors = {})`); tipizovani primjeri `roofFixture: RoofResponse`, `roofsFixture: RoofsResponse`, `forecastFixture: ForecastResponse`, `dailyFixture: DailyResponse`, `previewFixture: ProductionPreviewResponse` (uvoz iz `@/fixtures/*.json` sa `as`; `roofFixture`/`roofsFixture` imaju `*_fetched_at: null`); `syncedRoof: RoofResponse` = `{ ...roofFixture, forecast_fetched_at: '2026-12-04T09:45:49Z', satellite_fetched_at: '2026-12-04T09:45:49Z' }` — krov 8 poslije prvog povlačenja; `dailyWithActual(): DailyResponse` — kopija `dailyFixture` sa `actual_kwh` 22.11. 3,6; 23.11. 3,0; 24.11. 10,9; 25.11. 2,7; 26.11. 1,4; 28.11. 1,8; 29.11. 6,1; 30.11. 10,8; 1.12. 11,1; 2.12. 11,0; 3.12. 10,9 (varijanta dizajna; 27.11. bez unosa). Bez sopstvenih jsdom dodataka i `cleanup` poziva (setup Faze A).

- [ ] **Step 1: Napiši test koji pada** (`format.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { roofFixture, roofsFixture } from './test-utils';
import { addDays, aspectLabel, formatDecimal, instantHour, instantTime, kwhText, localDate, plural, roofFactParts } from './format';

describe('format', () => {
    it('formats decimals the Montenegrin way', () => {
        expect(formatDecimal(9.947, 0, 2)).toBe('9,95');
        expect(formatDecimal(11.8, 0, 2)).toBe('11,8');
        expect(formatDecimal(3, 1, 1)).toBe('3,0');
        expect(formatDecimal(0.92, 2, 2)).toBe('0,92');
        expect(kwhText(10.721)).toBe('10,72 kWh');
        expect(kwhText(null)).toBe('—');
    });
    it('uses the Podgorica day, not the browser day', () => {
        expect(localDate(new Date('2026-12-04T09:45:49Z'))).toBe('2026-12-04');
        expect(localDate(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
        expect(addDays('2026-12-05', -13)).toBe('2026-11-22');
        expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    });
    it('labels instants like the design', () => {
        expect(instantTime('2026-12-04T09:45:49Z')).toBe('10:45');
        expect(instantTime('2026-12-04T09:00:00Z')).toBe('10:00');
    });
    it('labels hours across daylight saving changes', () => {
        expect(instantHour('2026-12-04T10:00:00Z')).toBe('11');
        expect(instantHour('2026-10-25T10:00:00Z')).toBe('11');
        expect(instantHour('2026-03-29T10:00:00Z')).toBe('12');
    });
    it('picks Montenegrin plural forms', () => {
        const dan = { one: 'dan', few: 'dana', other: 'dana' };
        const greska = { one: 'greška', few: 'greške', other: 'grešaka' };
        expect([1, 21, 3, 12].map((n) => plural(n, dan))).toEqual(['dan', 'dan', 'dana', 'dana']);
        expect([1, 2, 5, 11].map((n) => plural(n, greska))).toEqual(['greška', 'greške', 'grešaka', 'grešaka']);
    });
    it('names the side a roof faces', () => {
        expect(aspectLabel(54)).toBe('jugozapad');
        expect(aspectLabel(-2)).toBe('jug');
        expect(aspectLabel(-90)).toBe('istok');
        expect(aspectLabel(180)).toBe('sjever');
        expect(aspectLabel(-180)).toBe('sjever');
    });
    it('describes the roof in parts that each carry a source', () => {
        expect(roofFactParts(roofFixture)).toEqual({ kwp: '3,9 kWp', shape: 'dvovodni krov, nagib 30°', aspect: 'gleda na jugozapad' });
        expect(roofFactParts(roofsFixture.roofs[1])).toEqual({ kwp: '10 kWp', shape: 'ravan krov, nagib 0°', aspect: null });
    });
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/format.test.ts` → „Failed to resolve import './format'".

- [ ] **Step 3: Implementiraj `format.ts`, `types.ts`, `test-utils.tsx`**
  - Sati iz `Intl.DateTimeFormat(..., { timeZone: 'Europe/Podgorica', hourCycle: 'h23' }).formatToParts` i sastavljanje dijelova (datume formatira Faza A). `localDate` preko `en-CA` formata. `addDays` računa nad `Date.UTC(y, m - 1, d + days)`.
  - `roofFactParts`: `kwp` = `'{kWp} kWp'` (`formatDecimal(v, 0, 1)`), `shape` = `'{tip} krov, nagib {tilt}°'` (nagib cio broj; tip: `flat` → `ravan`, `mono` → `jednovodni`, `gable` → `dvovodni`), `aspect` = `'gleda na {aspectLabel}'` ili `null` kad je nagib 0. Prikaz u jednom redu je `{kwp} · {shape}[, {aspect}]` (Task 6).
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add resources/js/features/monitoring && git commit -m "feat(monitoring-ui): Podgorica-time formatting and test helpers"`

---

### Task 3: Satna prognoza i najbolji sati

**Files:**
- Create: `resources/js/features/monitoring/hourly.ts`, `resources/js/features/monitoring/freshness.ts`
- Create: `resources/js/features/monitoring/components/{segmented-control,resource-boundary,hourly-forecast-card}.tsx`
- Test: `resources/js/features/monitoring/hourly.test.ts`, `resources/js/features/monitoring/freshness.test.ts`, `resources/js/features/monitoring/hourly-forecast-card.test.tsx`

**Interfaces:**
- Consumes: `ForecastResponse`, `ForecastDay` (Task 2); `instantHour`, `instantTime`, `kwhText` (Task 2); `formatDate`, `formatDayMonth` (`@/lib/format`, Faza A); `SourceBadge` (`@/components/source-badge`).
- Produces:
  - `freshness.ts`: `STALE_AFTER_MINUTES = 120`; `isStale(fetchedAt: string | null, now: Date): boolean` (`null` → `false`; stariji od 120 min → `true`); `freshnessChip(layer: 'prognoza' | 'satelit', fetchedAt: string | null, now: Date): { state: 'fresh' | 'stale' | 'waiting'; text: string }` — `'{layer} · osvježeno {d.M.} u {HH:MM}'`, `'{layer} · posljednji podatak {d.M.} u {HH:MM}'`, `'{layer} · čeka prvo povlačenje'`; `staleSince(times: (string | null)[], now: Date): string | null` — najstariji zastarjeli trenutak ili `null`.
  - `type HourlyBar = { key: string; x: number; label: string; kwh: number | null; kind: 'past' | 'best' | 'future' }`
  - `type HourlyView = { day: string; bars: HourlyBar[]; best: { x1: number; x2: number; label: string } | null; nowX: number | null; hasData: boolean }`
  - `buildHourlyView(day: ForecastDay, now: Date): HourlyView` — `bars` = sati od prvog do posljednjeg sa `kwh > 0`; `x` = indeks u `bars`; `kind`: `best` ako je `start` u `[best_hours.start, best_hours.end)`, inače `past` ako je kraj sata (`start + 1 h`) ≤ `now`, inače `future`; `best.x1 = x prvog − 0,5`, `best.x2 = x posljednjeg + 0,5`, `best.label` = `'{instantHour(start)}–{instantHour(end)} h'`; `nowX` = `x sata koji sadrži now − 0,5 + udio proteklog sata`, `null` kad `now` nije u prikazanim satima; `hasData` = bar jedan sat ima `kwh !== null`.
  - `<SegmentedControl<T extends string | number> options={{ value: T; label: string; disabled?: boolean }[]} value onChange label />` — `role="tablist"`, dugmad `role="tab"` sa `aria-selected`; pozadina izabranog klizi (`motion` `layoutId`, 250 ms `--ease-out`).
  - `<ResourceBoundary<T> state={ResourceState<T>} skeletonClassName={string}>{(data: T) => ReactNode}</ResourceBoundary>` — `loading && !data` → shadcn `Skeleton` (`motion-reduce:animate-none`); `error && !data` → „Podaci trenutno nijesu dostupni." + dugme „Pokušaj ponovo" (`state.reload`); inače `children(data)`.
  - `<HourlyForecastCard forecast={ForecastResponse} now={Date} />`

- [ ] **Step 1: Napiši testove koji padaju**

`freshness.test.ts`:

```ts
it('tells fresh, stale and waiting layers apart', () => {
    expect(freshnessChip('prognoza', '2026-12-04T09:45:49Z', NOW)).toEqual({ state: 'fresh', text: 'prognoza · osvježeno 4.12. u 10:45' });
    expect(freshnessChip('prognoza', '2026-12-03T13:25:00Z', NOW)).toEqual({ state: 'stale', text: 'prognoza · posljednji podatak 3.12. u 14:25' });
    expect(freshnessChip('satelit', null, NOW)).toEqual({ state: 'waiting', text: 'satelit · čeka prvo povlačenje' });
});
it('allows two missed hourly runs', () => {
    expect(isStale('2026-12-04T07:45:49Z', NOW)).toBe(false);   // tačno 120 min
    expect(isStale('2026-12-04T07:44:49Z', NOW)).toBe(true);
    expect(isStale(null, NOW)).toBe(false);
    expect(staleSince(['2026-12-03T13:25:00Z', '2026-12-04T09:45:49Z'], NOW)).toBe('2026-12-03T13:25:00Z');
    expect(staleSince(['2026-12-04T09:45:49Z', null], NOW)).toBeNull();
});
```

`hourly.test.ts`:

```ts
const [today, tomorrow] = forecastFixture.days;

it('shows sunny hours of today with past, best and future bars', () => {
    const view = buildHourlyView(today, NOW);
    expect(view.bars.map((b) => b.label)).toEqual(['7', '8', '9', '10', '11', '12', '13', '14', '15']);
    expect(view.bars.map((b) => b.kind)).toEqual(['past', 'past', 'past', 'future', 'best', 'best', 'best', 'future', 'future']);
    expect(view.bars[4].kwh).toBe(1.75);
    expect(view.best).toEqual({ x1: 3.5, x2: 6.5, label: '11–14 h' });
    expect(view.nowX).toBeCloseTo(3.2636, 3);
});
it('has no now line tomorrow', () => {
    const view = buildHourlyView(tomorrow, NOW);
    expect(view.nowX).toBeNull();
    expect(view.best?.label).toBe('11–14 h');
    expect(view.bars.every((b) => b.kind !== 'past')).toBe(true);
});
it('handles a day without data', () => {
    const empty = { ...today, hours: [], best_hours: null, total_kwh: { value: null, unit: 'kWh', src: 'open-meteo-forecast' } };
    expect(buildHourlyView(empty, NOW)).toMatchObject({ bars: [], best: null, nowX: null, hasData: false });
    const nulls = { ...empty, hours: today.hours.map((h) => ({ ...h, kwh: null })) };
    expect(buildHourlyView(nulls, NOW).hasData).toBe(false);
});
it('keeps unique keys on the 25-hour day', () => {
    const hours = Array.from({ length: 25 }, (_, i) => ({
        start: new Date(Date.UTC(2026, 9, 24, 22 + i)).toISOString(), kwh: i >= 8 && i <= 16 ? 1 : 0 }));
    const view = buildHourlyView({ day: '2026-10-25', hours, best_hours: null, total_kwh: { value: 9, unit: 'kWh', src: 'open-meteo-forecast' } }, NOW);
    expect(new Set(view.bars.map((b) => b.key)).size).toBe(view.bars.length);
    expect(view.bars[0].label).toBe('7');
});
```

(25. 10. 2026. u 03:00 CEST sat se vraća na 02:00 CET; početak `2026-10-24T22:00:00Z` je ponoć, indeks 8 = `2026-10-25T06:00:00Z` = 7 h CET.)

`hourly-forecast-card.test.tsx` (`vi.mock('@inertiajs/react', async () => (await import('./test-utils')).inertiaModuleMock)`, `vi.mock('@/components/source-badge', async () => (await import('./test-utils')).sourceBadgeMock)`; jsdom dodaci i `cleanup` iz setup-a Faze A):

```ts
it('shows best hours and day totals', () => {
    render(<HourlyForecastCard forecast={forecastFixture} now={NOW} />);
    screen.getByText('Prognoza proizvodnje po satima');
    screen.getByText('kWh po satu · još nije prilagođeno tvom krovu');
    screen.getByText('11–14 h');
    screen.getByText('Uključi bojler, veš-mašinu ili punjenje auta u ovom periodu.');
    screen.getByText('9,95 kWh');
    screen.getByText('10,72 kWh');
    screen.getByText('Prognoza za 4.12.: ukupno 9,95 kWh, najbolji sati 11–14 h.');   // sr-only figcaption
});
it('switches to tomorrow', () => {
    render(<HourlyForecastCard forecast={forecastFixture} now={NOW} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Sjutra' }));
    screen.getByText('Prognoza za 5.12.: ukupno 10,72 kWh, najbolji sati 11–14 h.');
});
it('says when the forecast is corrected by k', () => {
    render(<HourlyForecastCard forecast={{ ...forecastFixture, calibration_k: { value: 0.92, src: 'voltis' } }} now={NOW} />);
    screen.getByText('kWh po satu · korigovano faktorom k');
    expect(badgeSources()).toEqual(['open-meteo-forecast', 'voltis', 'open-meteo-forecast', 'open-meteo-forecast']);
});
it('cites a source for the bars and both totals', () => {
    render(<HourlyForecastCard forecast={forecastFixture} now={NOW} />);
    expect(badgeSources()).toEqual(['open-meteo-forecast', 'open-meteo-forecast', 'open-meteo-forecast']);   // stubići, danas, sjutra
});
it('marks a stale forecast', () => {
    const refreshed_at = { ...forecastFixture.refreshed_at, forecast: '2026-12-03T13:25:00Z' };
    render(<HourlyForecastCard forecast={{ ...forecastFixture, refreshed_at }} now={NOW} />);
    screen.getByText('Zastarjelo');
    screen.getByText('podatak od 3.12.2026. u 14:25');
});
it('explains an empty day instead of drawing nothing', () => {
    const empty = { ...forecastFixture.days[0], hours: [], best_hours: null, total_kwh: { value: null, unit: 'kWh', src: 'open-meteo-forecast' } };
    render(<HourlyForecastCard forecast={{ ...forecastFixture, days: [empty, { ...empty, day: '2026-12-05' }], refreshed_at: { forecast: null, satellite: null } }} now={NOW} />);
    screen.getByText('Prognoza stiže u roku od sat vremena od čuvanja krova.');
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/hourly resources/js/features/monitoring/freshness` → „Failed to resolve import".

- [ ] **Step 3: Implementiraj** (izgled `moj-krov-1440.png`, `moj-krov-390.png`, `stanje-izvor-nedostupan-1440.png`)
  - Kartica: naslov „Prognoza proizvodnje po satima"; podnaslov „kWh po satu · još nije prilagođeno tvom krovu" (`calibration_k.value === null`) ili „kWh po satu · korigovano faktorom k", a odmah iza teksta značka sloja stubića `<SourceBadge src={izabraniDan.total_kwh.src} sources={forecast.sources} />` i, kad je k primijenjen, `<SourceBadge src={calibration_k.src} … />` (redosljed u DOM-u: stubići, k, danas, sjutra); kad je `isStale(refreshed_at.forecast, now)`: podnaslov „podatak od {formatDate} u {instantTime}" i oznaka „Zastarjelo" (`bg-warning-soft text-warning`, mono, velika slova kroz CSS). `SegmentedControl` „Danas" / „Sjutra" (dan bez podataka je `disabled` osim izabranog).
  - Grafikon (Recharts `BarChart`, numerička `XAxis` nad `x`, `domain [-0.5, n - 0.5]`, oznake iz `label`; visina 240 px, na < 640 px 200 px): `Bar` sa `Cell` boje `past` `var(--color-ink-200)`, `future` `var(--color-ink-300)`, `best` `var(--color-sun-500)`; oznaka ose najboljeg sata `font-semibold` `var(--color-sun-700)`; `ReferenceArea` `best.x1–x2` `var(--color-sun-100)`; `ReferenceLine x={nowX}` `var(--color-ink-900)`. Zastarjelo → stubići `fillOpacity 0.5`. Bez podataka: „Prognoza stiže u roku od sat vremena od čuvanja krova."; podaci postoje, a svi su 0: „Za ovaj dan se ne očekuje proizvodnja.".
  - Desni panel (ispod grafikona na telefonu): „Najbolji sati za potrošnju" (ikonica sunca, `bg-accent`), veliko `best.label` (`font-display`), „Uključi bojler, veš-mašinu ili punjenje auta u ovom periodu."; bez `best`: „Za ovaj dan nema izraženih sunčanih sati.". Redovi „Danas ukupno" / „Sjutra ukupno" sa `kwhText(total_kwh.value)` (mono) i `<SourceBadge src={total_kwh.src} sources={forecast.sources} />`.
  - `<figure>` sa sr-only `<figcaption>`: „Prognoza za {formatDayMonth}: ukupno {kwhText}, najbolji sati {best.label}." (bez najboljih sati: samo do „ukupno …").
  - Pokret (MOTION §3.4): stubići `animationDuration={400}`; pojas najboljih sati kao `ReferenceArea shape` = `motion.rect` `opacity 0 → 1`, 200 ms, kašnjenje 400 ms; promjena dana: sadržaj grafikona `opacity` 150 ms (`key` = dan); linija „sada" bez animacije. Reduced motion: sve odmah.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): hourly forecast with best hours`

---

### Task 4: Dnevni grafikon očekivano / izmjereno / stvarno

**Files:**
- Create: `resources/js/features/monitoring/daily.ts`
- Create: `resources/js/features/monitoring/components/daily-chart-card.tsx`
- Test: `resources/js/features/monitoring/daily.test.ts`, `resources/js/features/monitoring/daily-chart-card.test.tsx`

**Interfaces:**
- Consumes: `DailyResponse`, `DailyDay`, `DailyRangeDays` (Task 2); `localDate`, `addDays`, `instantTime`, `kwhText`, `formatDecimal`, `plural` (Task 2); `formatDayMonth` (`@/lib/format`, Faza A); `SegmentedControl` (Task 3); `production` iz `@/routes/roofs`.
- Produces:
  - `dailyRange(days: DailyRangeDays, now: Date): { from: string; to: string }` — `to = addDays(localDate(now), 1)`, `from = addDays(to, -(days - 1))`
  - `type DailyPoint = { day: string; label: string; expected: number | null; measured: number | null; measuredPartial: number | null; measuredLink: number | null; actual: number | null }`
  - `buildDailyView(response: DailyResponse, range: { from: string; to: string }, now: Date): { points: DailyPoint[]; hasActual: boolean; hasAnyData: boolean; todayNote: string | null; missingActualDays: string[] }`
    - jedna tačka po datumu opsega (redovi van opsega se odbacuju — u razvoju `lib/api` vraća cijeli primjer); datum bez reda → sve `null`;
    - `measured` samo za dane bez `in_progress`; dan sa `in_progress` ide u `measuredPartial`, a `measuredLink` ima vrijednost samo za njega i prethodni dan sa `measured` (tačkasta spojnica);
    - `todayNote` kad red sa `in_progress` ima `measured_kwh` i `measured_until`: „{d.M.} je dan u toku: izmjereno {formatDecimal(_, 0, 2)} kWh je zbir do {instantTime(measured_until)}." + „ Za {d.M. sjutra} postoji samo prognoza." kad sjutrašnji red ima `expected_kwh` i nema `measured_kwh`;
    - `missingActualDays`: kad `hasActual`, datumi prije današnjeg, od prvog datuma sa `actual` naovamo, bez `actual`;
    - `hasAnyData` = bar jedna tačka ima neku vrijednost.
  - `<DailyChartCard roofId={number} daily={DailyResponse} range={DailyRangeDays} onRangeChange={(r: DailyRangeDays) => void} now={Date} />`
- Consumes (dodatno): `SourceBadge` (`@/components/source-badge`).

- [ ] **Step 1: Napiši testove koji padaju**

`daily.test.ts`:

```ts
const range14 = dailyRange(14, NOW);

it('ranges over the Podgorica calendar', () => {
    expect(range14).toEqual({ from: '2026-11-22', to: '2026-12-05' });
    expect(dailyRange(30, NOW)).toEqual({ from: '2026-11-06', to: '2026-12-05' });
    expect(dailyRange(14, new Date('2026-12-04T23:30:00Z'))).toEqual({ from: '2026-11-23', to: '2026-12-06' });
});
it('builds 14 days with the day in progress', () => {
    const view = buildDailyView(dailyFixture, range14, NOW);
    expect(view.points).toHaveLength(14);
    expect(view.points[0]).toEqual({ day: '2026-11-22', label: '22.11.', expected: 2.56, measured: 3.94,
        measuredPartial: null, measuredLink: null, actual: null });
    const byDay = Object.fromEntries(view.points.map((p) => [p.day, p]));
    expect(byDay['2026-12-04']).toMatchObject({ expected: 9.95, measured: null, measuredPartial: 1.69, measuredLink: 1.69 });
    expect(byDay['2026-12-03']).toMatchObject({ expected: 10.84, measured: 11.8, measuredLink: 11.8 });
    expect(byDay['2026-12-05']).toMatchObject({ expected: 10.72, measured: null, measuredLink: null });
    expect(view.hasActual).toBe(false);
    expect(view.missingActualDays).toEqual([]);
    expect(view.todayNote).toBe('4.12. je dan u toku: izmjereno 1,69 kWh je zbir do 10:00. Za 5.12. postoji samo prognoza.');
});
it('keeps empty dates on the 30 day axis', () => {
    const view = buildDailyView(dailyFixture, dailyRange(30, NOW), NOW);
    expect(view.points).toHaveLength(30);
    expect(view.points[0]).toMatchObject({ day: '2026-11-06', expected: null, measured: null, actual: null });
    expect(view.points[16]).toMatchObject({ day: '2026-11-22', expected: 2.56 });
});
it('finds days without an actual entry', () => {
    const view = buildDailyView(dailyWithActual(), range14, NOW);
    expect(view.hasActual).toBe(true);
    expect(view.missingActualDays).toEqual(['2026-11-27']);
    expect(view.points.find((p) => p.day === '2026-11-27')?.actual).toBeNull();
});
it('knows when there is nothing yet', () => {
    const blank = { ...dailyFixture, days: dailyFixture.days.map((d) => ({ ...d, expected_kwh: null, measured_kwh: null, actual_kwh: null, in_progress: false, measured_until: null })) };
    expect(buildDailyView(blank, range14, NOW)).toMatchObject({ hasAnyData: false, todayNote: null });
});
```

`daily-chart-card.test.tsx` (isti `vi.mock` za `@inertiajs/react` i `@/components/source-badge` kao Task 3):

```ts
it('cites a source for every layer and the day in progress', () => {
    render(<DailyChartCard roofId={8} daily={dailyFixture} range={14} onRangeChange={vi.fn()} now={NOW} />);
    expect(badgeSources()).toEqual(['open-meteo-forecast', 'open-meteo-satellite', 'user', 'open-meteo-satellite']);   // legenda × 3, napomena o 4.12.
});
it('invites the first entry while there is none', () => {
    render(<DailyChartCard roofId={8} daily={dailyFixture} range={14} onRangeChange={vi.fn()} now={NOW} />);
    screen.getByText('Očekivano, izmjereno, stvarno');
    screen.getByText('stvarno (još nema unosa)');
    screen.getByText('4.12. je dan u toku: izmjereno 1,69 kWh je zbir do 10:00. Za 5.12. postoji samo prognoza.');
    screen.getByText('Još nema unosa stvarne proizvodnje');
    expect(screen.getByRole('link', { name: 'Unesi proizvodnju' }).getAttribute('href')).toBe('/moj-krov/8/unos');
    expect(screen.getAllByRole('row')).toHaveLength(15);   // sr-only tabela: zaglavlje + 14 dana
});
it('points at a missing day once entries exist', () => {
    render(<DailyChartCard roofId={8} daily={dailyWithActual()} range={14} onRangeChange={vi.fn()} now={NOW} />);
    screen.getByText('stvarno (tvoj unos)');
    screen.getByText('Za 27.11. nema unosa stvarne proizvodnje.');
    expect(screen.getByRole('link', { name: 'Unesi' }).getAttribute('href')).toBe('/moj-krov/8/unos?dan=2026-11-27');
    expect(screen.queryByText('Još nema unosa stvarne proizvodnje')).toBeNull();
});
it('asks for the 30 day range', () => {
    const onRangeChange = vi.fn();
    render(<DailyChartCard roofId={8} daily={dailyFixture} range={14} onRangeChange={onRangeChange} now={NOW} />);
    fireEvent.click(screen.getByRole('tab', { name: '30 dana' }));
    expect(onRangeChange).toHaveBeenCalledWith(30);
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/daily`

- [ ] **Step 3: Implementiraj** (izgled `moj-krov-1440.png`, varijanta `moj-krov-varijanta-primjer-1440.png`; oznaka „PRIMJER" iz dizajna se ne prikazuje)
  - Zaglavlje: „Očekivano, izmjereno, stvarno", „kWh dnevno", `SegmentedControl` „14 dana" / „30 dana". Legenda (HTML, ne Recharts): „očekivano (prognoza)" isprekidano `series-expected`, „izmjereno (satelit)" puno `series-measured`, „stvarno (tvoj unos)" `series-actual` ili prigušeno „stvarno (još nema unosa)"; iza svake stavke `<SourceBadge src={daily.layers.<sloj>.src} sources={daily.sources} />` (i uz prigušeno „stvarno").
  - Recharts `LineChart` (280 px; 220 px na < 640 px), `XAxis dataKey="label"` sa najviše 7 oznaka na desktopu i 5 na telefonu, `YAxis` cijeli brojevi: `expected` `strokeDasharray="6 4"`; `measured` puna; `measuredLink` `strokeDasharray="2 4"` iste boje; `measuredPartial` samo tačka (šuplji krug r 5, bijela ispuna); `actual` sa tačkama r 3; sve `connectNulls={false}`, bez tačaka osim navedenih. Kad je `!hasAnyData`: umjesto grafikona „Još nema dnevnih podataka. Prvi stižu u roku od sat vremena.".
  - Ispod: `todayNote` + `<SourceBadge src={daily.layers.measured.src} … />`; kad `hasActual` i ima `missingActualDays`: „Za {d.M.} nema unosa stvarne proizvodnje." (dva dana: „Za 27.11. i 29.11. …"; više: „Za 27.11., 29.11. i još N {plural dan} …") + link „Unesi" na `production.url(roofId, { query: { dan: <posljednji nedostajući> } })`; kad nema unosa: kutija `bg-accent` „Još nema unosa stvarne proizvodnje" / „Linija „stvarno" se pojavljuje kad uneseš prvi dan. Dovoljno je očitati dnevnu proizvodnju sa invertera." / dugme-link „Unesi proizvodnju" (`production.url(roofId)`).
  - sr-only `<table>` (Datum, Očekivano, Izmjereno, Stvarno; `kwhText`), jedan red po tački.
  - Pokret: `animationDuration={700}`, `animationBegin` 0 / 120 / 240 (očekivano, izmjereno, stvarno), `animationEasing="ease-out"`; kutija poziva ulazi poslije (`opacity`, `y 8 → 0`, 250 ms, kašnjenje 940 ms).
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): daily expected, measured and actual chart`

---

### Task 5: Kalibracija krova

**Files:**
- Create: `resources/js/features/monitoring/calibration.ts`
- Create: `resources/js/features/monitoring/components/{calibration-card,count-up}.tsx`
- Test: `resources/js/features/monitoring/calibration.test.ts`, `resources/js/features/monitoring/calibration-card.test.tsx`

**Interfaces:**
- Consumes: `DailyCalibration` (Task 2); `formatDecimal`, `plural` (Task 2); `SourceBadge`; `production` iz `@/routes/roofs`.
- Produces:
  - `CALIBRATION_RUN_TEXT = 'noćas u 03:00'`
  - `describeCalibration(c: DailyCalibration)` →
    `{ state: 'collecting'; entered: number; required: number; progress: number; boundsLabel: string }`
    | `{ state: 'pending'; entered: number; required: number }` (`usable_days ≥ min_days`, `k` još `null`)
    | `{ state: 'ready'; k: number; kLabel: string; summary: string; deviationBefore: string; deviationAfter: string; windowLabel: string; boundsLabel: string }`
    — `entered = usable_days`, `required = min_days.value`, `progress = min(entered / required, 1)`; `boundsLabel` `'{k_min}–{k_max}'` (`formatDecimal(_, 1, 2)`); `kLabel` dvije decimale; `summary`: razlika `round(|1 − k| · 100)`, `k < 1` → `'Krov daje oko {n} % manje od modela.'`, `k > 1` → `'… više …'`, 0 → `'Krov daje koliko i model.'`; odstupanja `'{1 decimala} %'` ili `'—'`; `windowLabel` `'{n} {plural dan}'` ili `'—'`.
  - `<CountUp value={number} from={number} decimals={number} durationMs={number} />` — prikazani broj `aria-hidden`, krajnja vrijednost u sr-only tekstu; reduced motion → odmah.
  - `<CalibrationCard roofId={number} calibration={DailyCalibration} sources={Record<string, SourceInfo>} />`

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const base = dailyFixture.calibration;
const ready = { ...base, k: { value: 0.92, src: 'voltis' }, window_days: 21, usable_days: 21, computed_at: '2026-12-04T02:00:00Z',
    deviation_before_pct: { value: 9.1, unit: '%', src: 'voltis' }, deviation_after_pct: { value: 2.4, unit: '%', src: 'voltis' } };

it('collects days before k exists', () => {
    expect(describeCalibration(base)).toEqual({ state: 'collecting', entered: 0, required: 14, progress: 0, boundsLabel: '0,6–1,1' });
});
it('waits for tonight once enough days exist', () => {
    expect(describeCalibration({ ...base, usable_days: 15 })).toEqual({ state: 'pending', entered: 15, required: 14 });
});
it('explains a ready factor', () => {
    expect(describeCalibration(ready)).toEqual({ state: 'ready', k: 0.92, kLabel: '0,92',
        summary: 'Krov daje oko 8 % manje od modela.', deviationBefore: '9,1 %', deviationAfter: '2,4 %',
        windowLabel: '21 dan', boundsLabel: '0,6–1,1' });
    expect(describeCalibration({ ...ready, k: { value: 1.05, src: 'voltis' } })).toMatchObject({ summary: 'Krov daje oko 5 % više od modela.' });
    expect(describeCalibration({ ...ready, k: { value: 0.998, src: 'voltis' } })).toMatchObject({ summary: 'Krov daje koliko i model.' });
});
```

`calibration-card.test.tsx`: stanje `collecting` prikazuje „Kalibracija ovog krova", „Koliko se tvoj krov razlikuje od modela.", „Nema dovoljno podataka", „Faktor k poredi tvoju stvarnu proizvodnju sa satelitskim mjerenjem i tako prilagođava prognozu tvom krovu. Treba najmanje 14 dana unosa.", „uneseno 0 od 14 dana", „granice k: 0,6–1,1" i link „Unesi proizvodnju" sa `href` `/moj-krov/8/unos`, a `badgeSources()` = `['param:calibration_min_days', 'param:calibration_k_min', 'param:calibration_k_max']`; stanje `ready` prikazuje „0,92" (sr-only), „Krov daje oko 8 % manje od modela. Faktor se računa naspram satelita, da greška prognoze ne uđe u njega.", „Odstupanje prije kalibracije" / „9,1 %", „Odstupanje poslije" / „2,4 %", „Prozor" / „21 dan", „Granice faktora" / „0,6–1,1", „Sljedeći račun" / „noćas u 03:00", a `badgeSources()` = `['voltis', 'voltis', 'voltis', 'voltis', 'param:calibration_k_min', 'param:calibration_k_max']` (k, prije, poslije, prozor, granice); stanje `pending` prikazuje „Dovoljno podataka — faktor se računa noćas u 03:00.". Mock-ovi kao Task 3.

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/calibration`
- [ ] **Step 3: Implementiraj** (izgled desna kartica u `moj-krov-1440.png` i `moj-krov-varijanta-primjer-1440.png`)
  - `collecting`/`pending`: „k = —" (mono), traka napretka (`bg-ink-200` sa `bg-sun-500`, `scaleX` = `progress`, 300 ms pri promjeni), red „uneseno {entered} od {required} dana" + `<SourceBadge src={min_days.src} />` i „granice k: {boundsLabel}" + `<SourceBadge src={k_min.src} />` `<SourceBadge src={k_max.src} />`, dugme-link sa obrubom „+ Unesi proizvodnju". U `pending` značka uz `min_days` ostaje, granice se ne prikazuju.
  - `ready`: „k =" + veliki broj (`font-display`, `CountUp` od 1,00 do `k`, 600 ms) + `<SourceBadge src={calibration.k.src} sources={sources} />`; `summary` + „ Faktor se računa naspram satelita, da greška prognoze ne uđe u njega."; pet redova (labela lijevo, vrijednost mono desno + značka): „Odstupanje prije kalibracije" (`deviation_before_pct.src`), „Odstupanje poslije" (`deviation_after_pct.src`), „Prozor" (`k.src`), „Granice faktora" (`k_min.src`, `k_max.src`), posljednji „Sljedeći račun" / `CALIBRATION_RUN_TEXT` (bez značke — raspored posla, ne broj iz izvora). Vrijednost „—" (nema broja) nema značku.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): calibration card`

---

### Task 6: Stranica Moj krov (`/moj-krov/{roof}`)

**Files:**
- Create: `resources/js/features/monitoring/api.ts`, `resources/js/features/monitoring/use-api-resource.ts`
- Create: `resources/js/features/monitoring/components/{roof-header,roof-facts,freshness-chips,stale-banner}.tsx`
- Create: `resources/js/features/monitoring/assets/roof-thumb.png`
- Modify: `resources/js/pages/monitoring/show.tsx` (ljuštura Faze A)
- Test: `resources/js/features/monitoring/use-api-resource.test.tsx`, `resources/js/features/monitoring/show-page.test.tsx`

**Interfaces:**
- Consumes: `apiGet`, `apiPost`, `ApiError` (`@/lib/api`); `index`, `show`, `forecast`, `daily`, `production` (`@/routes/api/roofs`); `index`, `show`, `production` (`@/routes/roofs`); `login`, `pack` (`@/routes`); `freshnessChip`, `staleSince` (Task 3); kartice iz Task 3–5; `dailyRange` (Task 4); `roofFactParts`, `RoofHeading` (Task 2); `SourceBadge`.
- Produces:
  - `api.ts`: `fetchRoofs(): Promise<RoofsResponse>`; `fetchRoof(roofId: number): Promise<RoofResponse>`; `fetchForecast(roofId: number): Promise<ForecastResponse>`; `fetchDaily(roofId: number, from: string, to: string): Promise<DailyResponse>` (`apiGet(daily.url(roofId), { from, to })`); `postProduction(roofId: number, body: ProductionRequest): Promise<ProductionPreviewResponse>`.
  - `useApiResource<T>(load: () => Promise<T>, deps: unknown[], options?: { refreshMs?: number }): ResourceState<T>` — pri promjeni `deps` učitava ponovo; greška pri ponovnom učitavanju čuva stare `data`; `refreshMs` ponavlja samo dok je `document.visibilityState === 'visible'`; `ApiError` sa `status === 401` → `router.visit(login.url())`.
  - `<RoofFacts roof={RoofFacts} sources={Record<string, SourceInfo>} />` — `<p data-testid="roof-facts">` sa `{kwp}` + značka `kwp.src` · `{shape}` + značka `tilt_deg.src` [`, {aspect}` + značka `aspect_deg.src`]; tekst ostaje u direktnim tekstualnim čvorovima `<p>` (značke su između), pa `toHaveTextContent` vidi jedan red.
  - `<RoofHeader roof={RoofHeading} sources={Record<string, SourceInfo>} eyebrow={string} actions={ReactNode} />` (tip je `Pick<RoofResponse, …>`, ne `RoofSummary` — `Show` šalje `RoofResponse`), `<FreshnessChips forecastAt={string | null} satelliteAt={string | null} now={Date} />`, `<StaleBanner forecastAt={string | null} satelliteAt={string | null} now={Date} onRetry={() => void} />` (ne renderuje ništa kad `staleSince` vrati `null`).

- [ ] **Step 1: Napiši testove koji padaju**

`use-api-resource.test.tsx` (`renderHook`, `waitFor`):
- `it('loads and reloads')` — `load` vraća 1 pa 2; poslije `reload()` `data === 2`.
- `it('keeps old data when a reload fails')` — drugi poziv baca `new Error('x')`; `data === 1`, `error` postavljen.
- `it('sends an expired session to login')` — `load` baca `apiError(401, 'Unauthenticated')`; `router.visit` pozvan sa `'/prijava'`.
- `it('refreshes only while visible')` — `vi.useFakeTimers()`, `refreshMs: 600000`; `advanceTimersByTime(600000)` → 2 poziva; `document.visibilityState` = `'hidden'` (`Object.defineProperty`) → poslije još 600000 i dalje 2.

`show-page.test.tsx` (`fixNow()`, `vi.mock('@/lib/api', async (orig) => ({ ...(await orig()), apiGet: vi.fn(), apiPost: vi.fn(), apiDelete: vi.fn() }))`, mock `@inertiajs/react` i `@/components/source-badge` kao Task 3):

```ts
const api = (roof: unknown = syncedRoof, forecast: unknown = forecastFixture, daily: unknown = dailyFixture) =>
    mockApiGet({ '/api/roofs/8': roof, '/api/roofs/8/forecast': forecast, '/api/roofs/8/daily': daily });
beforeEach(() => api());

it('renders the monitored roof', async () => {
    render(<Show roof={8} />);
    await screen.findByText('Parcela 2090/144, Podgorica');
    expect(screen.getByTestId('roof-facts')).toHaveTextContent('3,9 kWp · dvovodni krov, nagib 30°, gleda na jugozapad');
    expect(badgeSources(screen.getByTestId('roof-facts'))).toEqual(['rules', 'param:default_tilt_sloped', 'voltis']);
    screen.getByText('prognoza · osvježeno 4.12. u 10:45');
    screen.getByText('satelit · osvježeno 4.12. u 10:45');
    await screen.findByText('11–14 h');
    await screen.findByText('uneseno 0 od 14 dana');
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', { from: '2026-11-22', to: '2026-12-05' });
    expect(screen.getByRole('link', { name: 'Dokumentacija' }).getAttribute('href')).toBe('/dokumentacija/0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61');
    expect(screen.getAllByRole('link', { name: /Unesi proizvodnju/ })[0].getAttribute('href')).toBe('/moj-krov/8/unos');
});
it('loads 30 days on request', async () => {
    render(<Show roof={8} />);
    fireEvent.click(await screen.findByRole('tab', { name: '30 dana' }));
    await waitFor(() => expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', { from: '2026-11-06', to: '2026-12-05' }));
});
it('hides Dokumentacija without an assessment', async () => {
    api({ ...syncedRoof, assessment: null });
    render(<Show roof={8} />);
    await screen.findByText('Parcela 2090/144, Podgorica');
    expect(screen.queryByRole('link', { name: 'Dokumentacija' })).toBeNull();
});
it('warns when the forecast source is stale', async () => {
    api({ ...syncedRoof, forecast_fetched_at: '2026-12-03T13:25:00Z' });
    render(<Show roof={8} />);
    await screen.findByText('Open-Meteo trenutno ne odgovara');
    screen.getByText('Prikazujemo posljednji podatak od 3.12.2026. u 14:25. Pokušavamo ponovo svakog sata i ništa ne izmišljamo.');
    screen.getByText('prognoza · posljednji podatak 3.12. u 14:25');
});
it('waits for the first fetch of a new roof', async () => {
    const empty = { ...forecastFixture.days[0], hours: [], best_hours: null, total_kwh: { value: null, unit: 'kWh', src: 'open-meteo-forecast' } };
    api({ ...roofFixture, assessment: null },   // primjer: *_fetched_at su null
        { ...forecastFixture, refreshed_at: { forecast: null, satellite: null }, days: [empty, { ...empty, day: '2026-12-05' }] },
        { ...dailyFixture, days: dailyFixture.days.map((d) => ({ ...d, expected_kwh: null, measured_kwh: null, in_progress: false, measured_until: null })) });
    render(<Show roof={8} />);
    await screen.findByText('prognoza · čeka prvo povlačenje');
    await screen.findByText('Još nema dnevnih podataka. Prvi stižu u roku od sat vremena.');
    expect(document.body.textContent).not.toContain('NaN');
});
it('says when the roof is not yours', async () => {
    const missing = apiError(404, 'Not Found');
    api(missing, missing, missing);
    render(<Show roof={8} />);
    await screen.findByText('Ovaj krov ne postoji ili nije tvoj.');
    expect(screen.getByRole('link', { name: 'Moji krovovi' }).getAttribute('href')).toBe('/moj-krov');
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/use-api-resource.test.tsx resources/js/features/monitoring/show-page.test.tsx`

- [ ] **Step 3: Sličica** — `sips -c 92 148 --cropOffset 128 160 docs/design/export/moj-krov-1440.png --out resources/js/features/monitoring/assets/roof-thumb.png`; otvori fajl i provjeri da je na njemu samo kuća (148 × 92).

- [ ] **Step 4: Implementiraj** (izgled `moj-krov-1440.png`, `moj-krov-390.png`, gornji dio `stanje-izvor-nedostupan-1440.png`)
  - `Show({ roof })`: `<Head title="Moj krov" />`; `roofState = useApiResource(() => fetchRoof(id), [id], { refreshMs: 600000 })`, `forecastState` isto, `range` (`useState<DailyRangeDays>(14)`), `dailyState = useApiResource(() => fetchDaily(id, …dailyRange(range, new Date())), [id, range])`. `now = new Date()` pri svakom renderu.
  - Zaglavlje (`RoofHeader`, `sources` = `roof.sources`): sličica `roof-thumb.png` (148 × 92, `rounded-md`, skrivena < 640 px), eyebrow „Moj krov · Praćenje" (mono, velika slova kroz CSS), H1 `label` (`font-display`), `<RoofFacts>`; akcije: primarno „+ Unesi proizvodnju" (`Link` na `production.url(id)`), sa obrubom „Dokumentacija" (`pack.url(assessment.id)`, samo kad `assessment` postoji, skriveno < 640 px). Na telefonu primarno dugme preko cijele širine ispod naslova.
  - `FreshnessChips` (`forecast_fetched_at`, `satellite_fetched_at` krova): dva mono čipa iz `freshnessChip` — tačka `fresh` `bg-success`, `stale` `bg-sun-500`, `waiting` `bg-ink-300`. Kad se trenutak promijeni dok je stranica otvorena, tačka jednom `scale 1 → 1,6 → 1` (400 ms).
  - `StaleBanner` (iznad čipova; `bg-warning-soft`, ikonica sata): „Open-Meteo trenutno ne odgovara" / „Prikazujemo posljednji podatak od {formatDate(staleSince)} u {instantTime(staleSince)}. Pokušavamo ponovo svakog sata i ništa ne izmišljamo." / dugme „Pokušaj sada" → `reload` sva tri resursa.
  - Raspored: kartica prognoze preko cijele širine (`ResourceBoundary` + `HourlyForecastCard`); ispod `lg:grid-cols-[1fr_360px] gap-6`: `DailyChartCard` i `CalibrationCard` (obje iz `dailyState`; `calibration = daily.calibration`, `sources = daily.sources`). Kartice `bg-card rounded-lg border shadow-sm p-6`.
  - Greška krova `ApiError` 404 (ili 403): umjesto sadržaja „Ovaj krov ne postoji ili nije tvoj." + link „Moji krovovi" (`index.url()` iz `@/routes/roofs`). Ostale greške krova: `ResourceBoundary` poruka sa „Pokušaj ponovo".
- [ ] **Step 5: Pokreni — PASS**; `npm run types:check`
- [ ] **Step 6: Commit** — `feat(monitoring-ui): Moj krov page`

---

### Task 7: Lista krovova i prazno stanje (`/moj-krov`)

**Files:**
- Create: `resources/js/features/monitoring/components/{roof-card,empty-state}.tsx`
- Create: `resources/js/features/monitoring/assets/empty-roof.jpg`
- Modify: `resources/js/pages/monitoring/index.tsx`
- Test: `resources/js/features/monitoring/index-page.test.tsx`

**Interfaces:**
- Consumes: `fetchRoofs`, `useApiResource` (Task 6); `RoofFacts`, `FreshnessChips` (Task 6); `useChatStore` (`@/stores/chat`, akcije `setOpen`, `reset`; `open` početno `false`); `usePage` (`@inertiajs/react`, `flash.warning`); `map` (`@/routes`), `show` (`@/routes/roofs`).
- Produces: `<RoofCard roof={RoofSummary} sources={Record<string, SourceInfo>} now={Date} />`, `<EmptyState />`.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const warning = 'Prijava je uspjela, ali krov iz procjene nije sačuvan. Napravi procjenu ponovo.';

it('shows the empty state without roofs', async () => {
    mockApiGet({ '/api/roofs': { roofs: [], sources: {} } });
    render(<Index />);
    await screen.findByText('Još nemaš sačuvan krov');
    screen.getByText('Procijeni krov na mapi, pa ga sačuvaj da svaki dan pratiš očekivano, izmjereno i stvarno.');
    expect(screen.getByRole('link', { name: /Procijeni krov na mapi/ }).getAttribute('href')).toBe('/mapa');
});
it('opens the assistant on the map', async () => {
    mockApiGet({ '/api/roofs': { roofs: [], sources: {} } });
    render(<Index />);
    fireEvent.click(await screen.findByRole('button', { name: /Pitaj Voltis asistenta/ }));
    expect(useChatStore.getState().open).toBe(true);
    expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/mapa');
});
const onlyFirstRoof = { ...roofsFixture, roofs: [roofsFixture.roofs[0]] };
const syncedRoofs = {   // primjer ima *_fetched_at null (N1); krov 9 kao poslije povlačenja u 10:25 lokalno
    ...roofsFixture,
    roofs: [roofsFixture.roofs[0], { ...roofsFixture.roofs[1], forecast_fetched_at: '2026-12-04T09:25:00Z', satellite_fetched_at: '2026-12-04T09:25:00Z' }],
};

it('goes straight to the only roof', async () => {
    mockApiGet({ '/api/roofs': onlyFirstRoof });
    render(<Index />);
    await waitFor(() => expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/moj-krov/8', { replace: true }));
});
it('stays to show a login warning', async () => {
    inertiaModuleMock.usePage.mockReturnValue({ url: '/moj-krov', props: {}, flash: { warning } });
    mockApiGet({ '/api/roofs': onlyFirstRoof });
    render(<Index />);
    expect(await screen.findByRole('alert')).toHaveTextContent(warning);
    screen.getByText('Parcela 2090/144, Podgorica');
    expect(inertiaModuleMock.router.visit).not.toHaveBeenCalled();
});
it('lists several roofs', async () => {
    mockApiGet({ '/api/roofs': syncedRoofs });   // krov 8 (svjež, bez povlačenja) i demo krov 9 (bez procjene, povučen)
    render(<Index />);
    await screen.findByText('Moji krovovi');
    expect(screen.getByRole('link', { name: /Skupština Crne Gore, Podgorica/ })).toHaveAttribute('href', '/moj-krov/9');
    screen.getByText('prognoza · čeka prvo povlačenje');
    screen.getByText('prognoza · osvježeno 4.12. u 10:25');
    expect(screen.getAllByTestId('roof-facts').map((p) => badgeSources(p)))
        .toEqual([['rules', 'param:default_tilt_sloped', 'voltis'], ['voltis', 'voltis']]);   // ravan krov: bez strane
    expect(inertiaModuleMock.router.visit).not.toHaveBeenCalled();
});
```

(`beforeEach`: `fixNow()`, `inertiaModuleMock.router.visit.mockReset()`, `inertiaModuleMock.usePage.mockReturnValue({ url: '/moj-krov', props: {}, flash: {} })`, `useChatStore.getState().reset()`; mock-ovi `@inertiajs/react`, `@/components/source-badge` kao Task 3, `@/lib/api` kao Task 6.)

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/index-page.test.tsx`
- [ ] **Step 3: Slika** — `sips -s format jpeg -s formatOptions 80 -Z 1120 docs/design/generated-3.png --out resources/js/features/monitoring/assets/empty-roof.jpg`
- [ ] **Step 4: Implementiraj** (izgled `stanje-prazno-1440.png`, `stanje-prazno-390.png`)
  - `Index()`: `<Head title="Moj krov" />`; `useApiResource(fetchRoofs, [])`; `flash.warning` → poruka `role="alert"` (`bg-warning-soft`) iznad sadržaja; 0 krovova → `EmptyState`; 1 krov bez `flash.warning` → `router.visit(show.url(id), { replace: true })` u efektu (do tada skelet); inače eyebrow „Moj krov", H1 „Moji krovovi", mreža `RoofCard` (1 kolona, `md:grid-cols-2`).
  - `EmptyState`: slika `empty-roof.jpg` (560 × 230, `object-cover`, `rounded-lg`; na telefonu puna širina), ikonica kuće sa plusom u `bg-accent` kvadratu, H2 „Još nemaš sačuvan krov" (`font-display`), tekst iznad, dugmad „Procijeni krov na mapi →" (primarno, `Link` na `map.url()`) i „Pitaj Voltis asistenta" (sa obrubom, ikonica oblačića; `useChatStore.getState().setOpen(true)` pa `router.visit(map.url())`). Na telefonu dugmad jedno ispod drugog, puna širina.
  - `RoofCard` (`relative` kartica): sličica, `label` kao `Link` na `show.url(id)` koji se proteže preko cijele kartice (`after:absolute after:inset-0`), `<RoofFacts roof sources={roofs.sources} />` (`relative z-10`, da su značke — dugmad sa popoverom — klikabilne i nijesu unutar `<a>`), `FreshnessChips`.
- [ ] **Step 5: Pokreni — PASS**
- [ ] **Step 6: Commit** — `feat(monitoring-ui): roof list and empty state`

---

### Task 8: Unos jednog dana sa pregledom (`/moj-krov/{roof}/unos`)

**Files:**
- Create: `resources/js/features/monitoring/production-input.ts`
- Create: `resources/js/features/monitoring/components/{single-day-form,write-result-message}.tsx`
- Modify: `resources/js/pages/monitoring/production.tsx`
- Test: `resources/js/features/monitoring/production-input.test.ts`, `resources/js/features/monitoring/single-day-form.test.tsx`, `resources/js/features/monitoring/production-page.test.tsx`

**Interfaces:**
- Consumes: `fetchRoof`, `fetchDaily`, `postProduction`, `useApiResource` (Task 6); `localDate`, `addDays`, `kwhText`, `formatDecimal`, `plural` (Task 2); `formatDate`, `formatDayMonth` (`@/lib/format`, Faza A); `CALIBRATION_RUN_TEXT` (Task 5); `SourceBadge`; `show` (`@/routes/roofs`); `ApiError`.
- Produces:
  - `parseKwh(input: string): { ok: true; value: number } | { ok: false; error: 'empty' | 'not_a_number' | 'negative' }`
  - `KWH_INPUT_MESSAGES: Record<'empty' | 'not_a_number' | 'negative' | 'future', string>`
  - `SINGLE_DAY_ROW_MESSAGES: Partial<Record<ProductionError, string>>` (`ProductionError` = `NonNullable<PreviewRow['error']>`)
  - `rowStatusText(row: PreviewRow): string` — stanje reda pregleda; isti tekst koriste jedan dan (ovaj zadatak) i CSV (Task 9)
  - `initialEntryDay(search: string, now: Date): string` — `?dan=YYYY-MM-DD` ako je ispravan i ≤ danas, inače juče
  - `<WriteResultMessage written={number} roofId={number} />`
  - `<SingleDayForm roofId={number} now={Date} initialDay={string} onWritten={(r: ProductionPreviewResponse) => void} />`

- [ ] **Step 1: Napiši testove koji padaju**

`production-input.test.ts`:

```ts
it('reads kWh with a comma or a dot', () => {
    expect(parseKwh('3,2')).toEqual({ ok: true, value: 3.2 });
    expect(parseKwh('3.2')).toEqual({ ok: true, value: 3.2 });
    expect(parseKwh(' 10,84 ')).toEqual({ ok: true, value: 10.84 });
    expect(parseKwh('0')).toEqual({ ok: true, value: 0 });
});
it('refuses ambiguous or wrong input', () => {
    expect(parseKwh('')).toEqual({ ok: false, error: 'empty' });
    expect(parseKwh('abc')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseKwh('1.234,5')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseKwh('1e3')).toEqual({ ok: false, error: 'not_a_number' });
    expect(parseKwh('-1')).toEqual({ ok: false, error: 'negative' });
});
it('starts on yesterday or the requested day', () => {
    expect(initialEntryDay('', NOW)).toBe('2026-12-03');
    expect(initialEntryDay('?dan=2026-11-27', NOW)).toBe('2026-11-27');
    expect(initialEntryDay('?dan=2026-12-09', NOW)).toBe('2026-12-03');
    expect(initialEntryDay('?dan=27.11.2026', NOW)).toBe('2026-12-03');
});
it('describes each preview row', () => {
    const rows = previewFixture.rows;
    expect(rowStatusText(rows[0])).toBe('novo');
    expect(rowStatusText(rows[2])).toBe('zamjenjuje raniji unos (3,2 kWh)');
    expect(rowStatusText(rows[6])).toBe('greška: prazna vrijednost, red se preskače');
    expect(rowStatusText({ ...rows[0], status: 'unchanged' })).toBe('isto kao raniji unos');
    expect(rowStatusText({ ...rows[0], status: 'error', error: 'exceeds_capacity' })).toBe('greška: više nego što sistem može dati za dan (Wh umjesto kWh?), red se preskače');
});
```

`single-day-form.test.tsx` (`mockApiGet({ '/api/roofs/8/daily': dailyFixture })`, `vi.mocked(apiPost)`; mock-ovi `@inertiajs/react`, `@/components/source-badge` kao Task 3, `@/lib/api` kao Task 6):

```ts
const manualResponse = (changes: Partial<PreviewRow> = {}, dryRun = true): ProductionPreviewResponse => {
    const row: PreviewRow = { line: null, input: null, day: '2026-12-03', kwh: 3.2, status: 'new', previous_kwh: null, error: null, ...changes };
    const count = (status: PreviewRow['status']) => (row.status === status ? 1 : 0);
    return { dry_run: dryRun, source: 'manual', rows: [row],
        summary: { new: count('new'), replace: count('replace'), unchanged: count('unchanged'), error: count('error') },
        written: !dryRun && (row.status === 'new' || row.status === 'replace') ? 1 : 0 };
};
const typeKwh = (value: string) => fireEvent.change(screen.getByLabelText('Proizvodnja tog dana'), { target: { value } });

it('compares with expected and measured for the chosen day', async () => {
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={vi.fn()} />);
    await screen.findByText('10,84 kWh');
    screen.getByText('11,8 kWh');
    expect(badgeSources()).toEqual(['open-meteo-forecast', 'open-meteo-satellite']);
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', { from: '2026-12-03', to: '2026-12-03' });
});
it('previews the day before writing it, one request per step', async () => {
    let resolvePreview!: (v: ProductionPreviewResponse) => void;
    vi.mocked(apiPost)
        .mockReturnValueOnce(new Promise((r) => { resolvePreview = r; }))
        .mockResolvedValueOnce(manualResponse({}, false));
    const onWritten = vi.fn();
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={onWritten} />);
    typeKwh('3,2');
    const preview = screen.getByRole('button', { name: 'Pregledaj unos' });
    fireEvent.click(preview);
    fireEvent.click(preview);
    expect(preview).toBeDisabled();
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(apiPost)).toHaveBeenCalledWith('/api/roofs/8/production', { day: '2026-12-03', kwh: 3.2, dry_run: true });
    resolvePreview(manualResponse());
    await screen.findByText('novo');
    screen.getByText('3.12.2026.');
    screen.getByText('3,2 kWh');
    expect(onWritten).not.toHaveBeenCalled();
    const write = screen.getByRole('button', { name: 'Upiši dan' });
    fireEvent.click(write);
    fireEvent.click(write);
    await waitFor(() => expect(onWritten).toHaveBeenCalledWith(expect.objectContaining({ written: 1 })));
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(apiPost)).toHaveBeenLastCalledWith('/api/roofs/8/production', { day: '2026-12-03', kwh: 3.2, dry_run: false });
});
it('shows a replacement in the preview', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(manualResponse({ kwh: 3.0, status: 'replace', previous_kwh: 3.2 }));
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={vi.fn()} />);
    typeKwh('3,0');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText('zamjenjuje raniji unos (3,2 kWh)');
    screen.getByRole('button', { name: 'Upiši dan' });
});
it('drops the preview when the value changes', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(manualResponse());
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={vi.fn()} />);
    typeKwh('3,2');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText('novo');
    typeKwh('3,4');
    expect(screen.queryByText('novo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Upiši dan' })).toBeNull();
    screen.getByRole('button', { name: 'Pregledaj unos' });
});
it('explains bad input without sending', () => {
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={vi.fn()} />);
    typeKwh('1.234,5');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    screen.getByText('Upiši broj, npr. 9,1.');
    expect(vi.mocked(apiPost)).not.toHaveBeenCalled();
});
it('shows the server verdict on a refused day and offers no write', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(manualResponse({ kwh: 94, status: 'error', error: 'exceeds_capacity' }));
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={vi.fn()} />);
    typeKwh('94');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText('To je više nego što sistem može proizvesti za jedan dan. Provjeri da li je vrijednost u kWh, a ne u Wh.');
    expect(screen.queryByRole('button', { name: 'Upiši dan' })).toBeNull();
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(1);
});
it('has nothing to write when the day is unchanged', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(manualResponse({ status: 'unchanged', previous_kwh: 3.2 }));
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={vi.fn()} />);
    typeKwh('3,2');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText('Za 3.12. je već upisano 3,2 kWh.');
    expect(screen.queryByRole('button', { name: 'Upiši dan' })).toBeNull();
});
it('warns before replacing an earlier entry', async () => {
    const daily = { ...dailyFixture, days: dailyFixture.days.map((d) => d.day === '2026-12-03' ? { ...d, actual_kwh: 3.2 } : d) };
    mockApiGet({ '/api/roofs/8/daily': daily });
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" onWritten={vi.fn()} />);
    await screen.findByText('Već uneseno: 3,2 kWh. Novi unos ga zamjenjuje.');
    expect(badgeSources()).toContain('user');
});
```

`production-page.test.tsx`: zaglavlje „Unos stvarne proizvodnje" i „Parcela 2090/144, Podgorica · dnevna proizvodnja sa invertera ili brojila"; eyebrow link „Moj krov" vodi na `/moj-krov/8`; `WriteResultMessage` sa `written` 1, 3 i 13 daje „Upisan 1 dan proizvodnje", „Upisana 3 dana proizvodnje", „Upisano 13 dana proizvodnje" i uvijek „Kalibracija se računa noćas u 03:00.".

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/production-input.test.ts resources/js/features/monitoring/single-day-form.test.tsx resources/js/features/monitoring/production-page.test.tsx`
- [ ] **Step 3: Implementiraj** (izgled lijeva kartica `unos-proizvodnje-1440.png`, `unos-proizvodnje-390.png`; međustanje pregleda izgledom kao red CSV pregleda iz desne kartice)
  - `parseKwh`: `trim`; prazno → `empty`; `/^-?\d+([.,]\d+)?$/`, inače `not_a_number`; zarez → tačka; `< 0` → `negative`. `KWH_INPUT_MESSAGES`: `empty` „Upiši proizvodnju za taj dan.", `not_a_number` „Upiši broj, npr. 9,1.", `negative` „Proizvodnja ne može biti negativna.", `future` „Datum ne može biti u budućnosti.". `SINGLE_DAY_ROW_MESSAGES`: `negative_value` = `negative`, `future_day` = `future`, `exceeds_capacity` „To je više nego što sistem može proizvesti za jedan dan. Provjeri da li je vrijednost u kWh, a ne u Wh.", `invalid_date` „Datum nije ispravan.", `invalid_number` = `not_a_number`, `empty_value` = `empty`.
  - `rowStatusText`: `new` „novo"; `replace` „zamjenjuje raniji unos ({formatDecimal(previous_kwh, 1, 2)} kWh)"; `unchanged` „isto kao raniji unos"; greške „greška: {opis}, red se preskače" sa opisima `invalid_format` „red nije u obliku datum,kWh", `invalid_date` „neispravan datum", `empty_value` „prazna vrijednost", `invalid_number` „neispravan broj", `negative_value` „negativna vrijednost", `future_day` „dan u budućnosti", `exceeds_capacity` „više nego što sistem može dati za dan (Wh umjesto kWh?)", `duplicate_day` „dan se ponavlja u fajlu".
  - `SingleDayForm`: naslov „Jedan dan", „Brzi ručni unos."; „Datum" (shadcn `Input type="date"` sa ikonicom kalendara, `max` = danas lokalno); „Proizvodnja tog dana" (`inputMode="decimal"`, placeholder „kWh za taj dan", sufiks „kWh", pomoćni tekst „Očitaj dnevnu proizvodnju sa invertera."); pri promjeni datuma `fetchDaily(roofId, day, day)` i red tog dana iz odgovora: „Očekivano tog dana" `kwhText(expected_kwh)` + `SourceBadge src={layers.expected.src}`, „Izmjereno (satelit)" `kwhText(measured_kwh)` + `SourceBadge src={layers.measured.src}` (`sources` iz tog odgovora; uz „—" nema značke); kad red ima `actual_kwh`: „Već uneseno: {formatDecimal(_, 1, 2)} kWh. Novi unos ga zamjenjuje." + `SourceBadge src={layers.actual.src}`.
  - Dva koraka (stanje `idle` → `previewing` → `preview` → `writing`):
    1. Dugme „Pregledaj unos" (puna širina, primarno): `parseKwh` (greška → `KWH_INPUT_MESSAGES` ispod polja, bez zahtjeva) → `postProduction(roofId, { day, kwh, dry_run: true })`. Dok traje: dugme `disabled`, drugi klik ne šalje.
    2. Odgovor sa redom `new`/`replace`: okvir „Pregled prije upisa" (mono oznaka kao na CSV kartici) sa jednim redom `formatDate(day)` · `{formatDecimal(kwh, 1, 2)} kWh` · `rowStatusText(row)` (boje kao CSV: `new` `text-success`, `replace` `text-warning`), ispod „Odustani" (tekst dugme; briše pregled) i primarno „Upiši dan" → isti `{ day, kwh, dry_run: false }`; dok traje `disabled`, drugi klik ne šalje. Red `unchanged` → „Za {formatDayMonth(day)} je već upisano {formatDecimal(kwh, 1, 2)} kWh." bez dugmeta za upis; red `error` → `SINGLE_DAY_ROW_MESSAGES[error]` ispod polja, bez dugmeta za upis.
    3. Odgovor upisa: `written > 0` → `onWritten(response)`, prazno polje, pregled se briše; inače (stanje se promijenilo između pregleda i upisa) poruka reda kao u koraku 2.
    - Svaka promjena datuma ili broja briše pregled i vraća „Pregledaj unos". `ApiError` 422 → njegova `message` ispod polja; ostale greške → „Upis trenutno nije uspio. Pokušaj ponovo.".
  - `WriteResultMessage` (`bg-success-soft text-success`, ikonica kvačice; ulaz `opacity`, `y −8 → 0`, 250 ms): „{Upisan|Upisana|Upisano} {n} {dan|dana|dana} proizvodnje" + „Kalibracija se računa {CALIBRATION_RUN_TEXT}." + link „Pogledaj grafikon" (`show.url(roofId)`).
  - `Production({ roof })`: `<Head title="Unos proizvodnje" />`; `fetchRoof` za naslov; eyebrow „Moj krov · Unos" (dio „Moj krov" je link na `show.url(id)`), H1 „Unos stvarne proizvodnje", podnaslov „{label} · dnevna proizvodnja sa invertera ili brojila"; `lg:grid-cols-[400px_1fr] gap-6` — lijevo `SingleDayForm` (`initialDay = initialEntryDay(window.location.search, new Date())`), desno mjesto za CSV (Task 9); poslije uspjeha `WriteResultMessage` iznad kartica.
  - Pokret: okvir pregleda ulazi `opacity` + `y −8 → 0`, 250 ms (reduced motion: odmah).
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): single day production entry with preview`

---

### Task 9: CSV uvoz sa pregledom prije upisa

**Files:**
- Create: `resources/js/features/monitoring/csv-preview.ts`
- Create: `resources/js/features/monitoring/components/csv-import-card.tsx`
- Modify: `resources/js/pages/monitoring/production.tsx`
- Test: `resources/js/features/monitoring/csv-preview.test.ts`, `resources/js/features/monitoring/csv-import-card.test.tsx`

**Interfaces:**
- Consumes: `postProduction` (Task 6); `formatDecimal`, `plural` (Task 2); `formatDate` (`@/lib/format`, Faza A); `rowStatusText` (Task 8); `ApiError`.
- Produces:
  - `visiblePreviewRows(rows: PreviewRow[], limit?: number): { visible: PreviewRow[]; hiddenCount: number }` — `limit` 5; svi `error` i `replace` + prvi ostali redovi do `limit`, redom po `line`
  - `toWrite(summary: ProductionPreviewResponse['summary']): number` — `new + replace`
  - `previewSummaryText(summary): string` — dijelovi sa brojem 0 se izostavljaju
  - `writeButtonLabel(count: number): string`
  - `readFileText(file: File): Promise<string>` (`FileReader.readAsText`)
  - `<CsvImportCard roofId={number} onWritten={(r: ProductionPreviewResponse) => void} />`

- [ ] **Step 1: Napiši testove koji padaju**

`csv-preview.test.ts`:

```ts
it('keeps errors and replacements visible', () => {
    const { visible, hiddenCount } = visiblePreviewRows(previewFixture.rows);
    expect(visible.map((r) => r.day)).toEqual(['2026-11-21', '2026-11-22', '2026-11-23', '2026-11-24', '2026-11-27']);
    expect(hiddenCount).toBe(8);
});
it('summarises the preview', () => {
    expect(toWrite(previewFixture.summary)).toBe(12);
    expect(previewSummaryText(previewFixture.summary)).toBe('11 novih · 1 izmjena · 1 greška');
    expect(previewSummaryText({ new: 1, replace: 0, unchanged: 2, error: 2 })).toBe('1 novi · 2 bez promjene · 2 greške');
    expect(writeButtonLabel(12)).toBe('Upiši 12 dana');
    expect(writeButtonLabel(1)).toBe('Upiši 1 dan');
});
```

(Tekst stanja reda testira `production-input.test.ts`, Task 8.)

`csv-import-card.test.tsx` (mock-ovi kao Task 8; `const csv = 'date,kWh\n2026-11-21,9.1\n'`, `const csvFile = new File([csv], 'proizvodnja-novembar.csv', { type: 'text/csv' })`):

```ts
it('previews before writing and writes on confirm', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(previewFixture).mockResolvedValueOnce({ ...previewFixture, dry_run: false, written: 12 });
    const onWritten = vi.fn();
    render(<CsvImportCard roofId={8} onWritten={onWritten} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), { target: { files: [csvFile] } });
    await screen.findByText('proizvodnja-novembar.csv');
    expect(vi.mocked(apiPost)).toHaveBeenCalledWith('/api/roofs/8/production', { csv, dry_run: true });
    screen.getByText('13 redova · date,kWh');
    screen.getByText('21.11.2026.');
    screen.getByText('greška: prazna vrijednost, red se preskače');
    screen.getByText('… još 8 redova');
    screen.getByText('11 novih · 1 izmjena · 1 greška');
    const write = screen.getByRole('button', { name: 'Upiši 12 dana' });
    fireEvent.click(write);
    fireEvent.click(write);
    await waitFor(() => expect(onWritten).toHaveBeenCalledWith(expect.objectContaining({ written: 12 })));
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(apiPost)).toHaveBeenLastCalledWith('/api/roofs/8/production', { csv, dry_run: false });
});
it('cannot write when nothing is writable', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce({ ...previewFixture, summary: { new: 0, replace: 0, unchanged: 12, error: 1 } });
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), { target: { files: [csvFile] } });
    expect(await screen.findByRole('button', { name: 'Upiši 0 dana' })).toBeDisabled();
});
it('shows why the server refused the file', async () => {
    vi.mocked(apiPost).mockRejectedValueOnce(apiError(422, 'Polje CSV fajl ne smije imati više od 65536 karaktera.'));
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), { target: { files: [csvFile] } });
    await screen.findByText('Polje CSV fajl ne smije imati više od 65536 karaktera.');
});
it('clears the preview on cancel', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(previewFixture);
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), { target: { files: [csvFile] } });
    fireEvent.click(await screen.findByRole('button', { name: 'Odustani' }));
    expect(screen.queryByText('11 novih · 1 izmjena · 1 greška')).toBeNull();
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/csv`
- [ ] **Step 3: Implementiraj** (izgled desna kartica `unos-proizvodnje-1440.png`, `unos-proizvodnje-390.png`)
  - Tekst stanja svakog reda je `rowStatusText` (Task 8); boje: `new` ikonica plus, `text-success`; `replace` `text-warning`; `unchanged` `text-muted-foreground`; red greške `bg-destructive-soft`, tekst `text-destructive`. Oblici: novi `novi/nova/novih`, izmjena `izmjena/izmjene/izmjena`, bez promjene (nepromjenljivo), greška `greška/greške/grešaka`, red `red/reda/redova`, dan `dan/dana/dana`.
  - Kartica: „CSV fajl", „Više dana odjednom. Format: date,kWh", oznaka „Pregled prije upisa" (mono, `bg-muted`). Bez fajla: isprekidano polje „Izaberi CSV fajl ili ga prevuci ovdje" + dugme „Izaberi fajl" (skriveni `<input type="file" accept=".csv,text/csv,text/plain" aria-label="CSV fajl">`, prevlačenje radi isto). Sa fajlom: ime fajla, „{rows.length} {plural red} · date,kWh", dugme „Zamijeni". Tabela „Datum" / „kWh" / „Stanje" (`formatDate(day)` ili `input`; `formatDecimal(kwh, 1, 2)` ili „—"), `visiblePreviewRows` + dugme „… još N redova" koje otvara sve. Dno: `previewSummaryText` (bold), „Odustani" (tekst dugme), primarno `writeButtonLabel(toWrite)` (`disabled` kad je 0 ili dok zahtjev traje).
  - Tok: izbor fajla → `readFileText` → `postProduction(roofId, { csv, dry_run: true })` → pregled; „Upiši …" → isti `csv` sa `dry_run: false` → `onWritten(response)` i povratak na prazno stanje. `ApiError` 422 → njegova `message`; ostalo → „Pregled trenutno nije uspio. Pokušaj ponovo.".
  - Pokret: redovi pregleda ulaze `opacity` sa razmakom 20 ms (prvih 10), poruke `opacity` + `y −8 → 0` 250 ms.
  - `production.tsx`: desna kolona `CsvImportCard` sa istim `onWritten` kao `SingleDayForm`.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): CSV import with preview`

---

### Task 10: Brisanje krova i naloga (Moj krov)

Odluka orkestratora M16: zaglavlje Faze A ima meni korisnika (Moj krov, Odjava); brisanje krova i naloga je na ekranu Moj krov, uvijek sa potvrdom. SPEC §9 („Korisnik može obrisati nalog i sve krovove (kaskadno)"), §10 (DELETE rute). Server (tok `auth-roofs`) briše kaskadno, odbija krov sa naslovne strane (403 sa porukom) i odjavljuje poslije brisanja naloga.

**Files:**
- Create: `resources/js/features/monitoring/components/{delete-section,confirm-delete-dialog}.tsx`
- Modify: `resources/js/features/monitoring/api.ts`, `resources/js/pages/monitoring/show.tsx`, `resources/js/pages/monitoring/index.tsx`
- Test: `resources/js/features/monitoring/delete-section.test.tsx`; dopuna `show-page.test.tsx` i `index-page.test.tsx`

**Interfaces:**
- Consumes: `apiDelete`, `ApiError` (`@/lib/api`); `destroy` (`@/routes/api/roofs`), `destroy` (`@/routes/api/account`); `home`, `login` (`@/routes`); `index` (`@/routes/roofs`); shadcn `Dialog`, `DialogContent`, `DialogTitle`, `DialogDescription`, `DialogFooter`, `DialogTrigger`, `Button` (`@/components/ui`).
- Produces:
  - `api.ts`: `deleteRoof(roofId: number): Promise<void>` (`apiDelete(destroyRoof.url(roofId))`); `deleteAccount(): Promise<void>` (`apiDelete(destroyAccount.url())`).
  - `<ConfirmDeleteDialog triggerLabel={string} title={string} description={string} confirmLabel={string} onConfirm={() => Promise<void>} />` — dugme-okidač otvara dijalog; „Odustani" ga zatvara bez zahtjeva; potvrda poziva `onConfirm` jednom (dugme `disabled` dok traje); `ApiError` 401 → `router.visit(login.url())`; drugi `ApiError` → njegova `message` u dijalogu (`role="alert"`), dijalog ostaje otvoren; ostale greške → „Brisanje trenutno nije uspjelo. Pokušaj ponovo.".
  - `<DeleteSection roof?: { id: number; label: string } />` — sekcija „Brisanje podataka"; sa `roof` nudi i krov i nalog, bez `roof` samo nalog.

- [ ] **Step 1: Napiši testove koji padaju**

`delete-section.test.tsx` (mock-ovi `@inertiajs/react` i `@/lib/api` kao Task 6; `beforeEach`: `inertiaModuleMock.router.visit.mockReset()`, `vi.mocked(apiDelete).mockReset()`):

```ts
const roof = { id: 8, label: 'Parcela 2090/144, Podgorica' };

it('deletes the roof only after confirmation, once', async () => {
    vi.mocked(apiDelete).mockResolvedValue(undefined);
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši ovaj krov' }));
    const dialog = await screen.findByRole('dialog');
    within(dialog).getByText('Obrisati krov „Parcela 2090/144, Podgorica"?');
    within(dialog).getByText('Brišu se krov i svi njegovi podaci: prognoza, satelitska mjerenja, tvoj unos proizvodnje i kalibracija. Ovo se ne može vratiti.');
    expect(vi.mocked(apiDelete)).not.toHaveBeenCalled();
    const confirm = within(dialog).getByRole('button', { name: 'Da, obriši krov' });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() => expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/moj-krov', { replace: true }));
    expect(vi.mocked(apiDelete)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(apiDelete)).toHaveBeenCalledWith('/api/roofs/8');
});
it('keeps everything on cancel', async () => {
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši nalog' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Odustani' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(vi.mocked(apiDelete)).not.toHaveBeenCalled();
});
it('deletes the account and goes home', async () => {
    vi.mocked(apiDelete).mockResolvedValue(undefined);
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši nalog' }));
    const dialog = await screen.findByRole('dialog');
    within(dialog).getByText('Obrisati nalog?');
    within(dialog).getByText('Brišu se tvoj nalog, svi sačuvani krovovi sa svim podacima i procjene na kojima su napravljeni. Poslije toga se odjavljuješ. Ovo se ne može vratiti.');
    fireEvent.click(within(dialog).getByRole('button', { name: 'Da, obriši nalog' }));
    await waitFor(() => expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/', { replace: true }));
    expect(vi.mocked(apiDelete)).toHaveBeenCalledWith('/api/account');
});
it('explains why the showcase roof stays', async () => {
    vi.mocked(apiDelete).mockRejectedValue(apiError(403, 'Krov sa naslovne strane se ne može obrisati.'));
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši ovaj krov' }));
    fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Da, obriši krov' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Krov sa naslovne strane se ne može obrisati.');
    screen.getByRole('dialog');
    expect(inertiaModuleMock.router.visit).not.toHaveBeenCalled();
});
it('offers only the account without a roof', () => {
    render(<DeleteSection />);
    screen.getByRole('heading', { name: 'Brisanje podataka' });
    screen.getByRole('button', { name: 'Obriši nalog' });
    expect(screen.queryByRole('button', { name: 'Obriši ovaj krov' })).toBeNull();
});
```

Dopune: `show-page.test.tsx` → `it('offers deleting the roof and the account')` (poslije učitavanja krova postoje dugmad „Obriši ovaj krov" i „Obriši nalog"); `index-page.test.tsx` → u `shows the empty state without roofs` i `lists several roofs` postoji „Obriši nalog", a ne postoji „Obriši ovaj krov"; u `goes straight to the only roof` sekcija se ne prikazuje (preusmjerenje).

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/delete-section.test.tsx resources/js/features/monitoring/show-page.test.tsx resources/js/features/monitoring/index-page.test.tsx`
- [ ] **Step 3: Implementiraj** (dizajn nema ovu sekciju: tokeni, shadcn `Dialog`/`Button`, isti razmaci kao kartice)
  - `DeleteSection`: `<section aria-labelledby>` na dnu stranice, odvojen tankom linijom (`border-t pt-8 mt-12`); H2 „Brisanje podataka" (`font-display`, manji od naslova kartica), tekst „Podatke možeš obrisati u svakom trenutku. Brisanje se ne može vratiti." (`text-muted-foreground`); dugmad `variant="outline"` sa `text-destructive` jedno pored drugog (na telefonu jedno ispod drugog, puna širina): „Obriši ovaj krov" (samo sa `roof`), „Obriši nalog".
  - Krov: naslov „Obrisati krov „{label}"?", opis „Brišu se krov i svi njegovi podaci: prognoza, satelitska mjerenja, tvoj unos proizvodnje i kalibracija. Ovo se ne može vratiti.", potvrda „Da, obriši krov" (`variant="destructive"`) → `deleteRoof(id)` → `router.visit(roofsIndex.url(), { replace: true })` (lista: 0 krovova → prazno stanje, 1 → taj krov).
  - Nalog: naslov „Obrisati nalog?", opis „Brišu se tvoj nalog, svi sačuvani krovovi sa svim podacima i procjene na kojima su napravljeni. Poslije toga se odjavljuješ. Ovo se ne može vratiti.", potvrda „Da, obriši nalog" → `deleteAccount()` → `router.visit(home.url(), { replace: true })`.
  - `ConfirmDeleteDialog`: „Odustani" (`variant="outline"`) i potvrda u `DialogFooter`; fokus pri otvaranju na „Odustani" (ne na brisanju); poruka greške iznad dugmadi (`text-destructive`, `role="alert"`); zatvaranje dijaloga briše poruku.
  - `show.tsx`: `<DeleteSection roof={{ id, label: roof.label }} />` ispod kartica, samo kad je krov učitan (ne uz 404 poruku). `index.tsx`: `<DeleteSection />` ispod liste i ispod praznog stanja; ne dok traje preusmjerenje na jedini krov.
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check`
- [ ] **Step 5: Commit** — `feat(monitoring-ui): delete roof and account with confirmation`

---

### Task 11: Vizuelna provjera, završna provjera i javljanje

**Files:** – (izmjene samo ako provjera nađe grešku u fajlovima toka)

- [ ] **Step 1: Vizuelna provjera (uslovno).** Ako `main` već ima tok `auth-roofs` (`git log main --oneline | grep -i "auth-roofs"`): `git merge main`, u `.env` worktree-ja `VITE_USE_FIXTURES=true` i `MAIL_MAILER=log`, `npm run dev`; na `https://voltis-monitoring-ui.test/prijava` traži link za `VOLTIS_DEMO_EMAIL`, otvori ga iz `storage/logs/laravel.log` (quoted-printable prelome sa `=` na kraju reda spoji). Uporedi sa slikama na 1440 i 390 px: `/moj-krov/8` ↔ `moj-krov-1440.png`, `moj-krov-390.png`; `/moj-krov/8/unos` ↔ `unos-proizvodnje-*`; `/moj-krov` (krovovi demo korisnika) ↔ lista iz Task 7. `lib/api` Faze A prepoznaje i putanje sa parametrom (`/api/roofs/8/forecast`), pa sve tri stranice rade nad primjerima; čipovi oba krova tada pokazuju „čeka prvo povlačenje" (`roof.json` i `roofs.json` imaju `*_fetched_at: null`) — to nije greška; stanje „osvježeno" pokrivaju komponentni testovi sa `syncedRoof`. Pregled jednog dana i dijaloge brisanja samo otvori (pregled, pa „Odustani"; dijalog, pa „Odustani") — ništa ne upisuj i ne briši. Provjeri i reduced motion (DevTools → Rendering → `prefers-reduced-motion: reduce`) i tastaturu u dijalogu (fokus na „Odustani", `Esc` zatvara). Razlike u razmacima, bojama ili tekstu ispravi u fajlovima toka. Vrati `.env` (`VITE_USE_FIXTURES` ukloni). Ako `auth-roofs` nije u `main`-u: preskoči i navedi to u poruci iz Step 4.
- [ ] **Step 2: Ugovorni testovi i dataset Faze A** — `grep -rn "tok: monitoring-ui" tests/` → bez rezultata (tok nema `skip` ni redova u `ContainerTest.php`; README pravilo 6 nema šta da skine).
- [ ] **Step 3: Provjere**

```bash
php artisan test --compact                 # sve PASS ili SKIPPED (tok: …)
vendor/bin/pint --dirty --format agent      # bez izmjena (tok ne mijenja PHP)
vendor/bin/phpstan analyse                  # bez grešaka
npm run types:check
npm run test
npm run build
npm run check                               # greške u fajlovima toka ispravi; tuđe samo navedi u poruci
git diff --name-only faza-a...HEAD | grep -vE '^resources/js/(pages|features)/monitoring/'   # prazno
```

- [ ] **Step 4: Javi orkestratoru** — `hc send t151 "tok monitoring-ui: gotovo, stream/monitoring-ui, stranice /moj-krov, /moj-krov/{roof}, /moj-krov/{roof}/unos nad primjerima (unos dana i CSV sa pregledom, brisanje krova/naloga sa potvrdom); vizuelna provjera: <urađena | čeka auth-roofs>"`.
