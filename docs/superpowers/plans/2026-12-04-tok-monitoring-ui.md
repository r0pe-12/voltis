# Tok `monitoring-ui` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Napraviti stranice `/moj-krov`, `/moj-krov/{roof}` i `/moj-krov/{roof}/unos` po dizajnu (`moj-krov-*`, `unos-proizvodnje-*`, `stanje-prazno-*`, stanje „izvor nedostupan" za Moj krov): satna prognoza sa najboljim satima, dnevni grafikon očekivano / izmjereno / stvarno, faktor k, svježina podataka, unos jednog dana i CSV sa pregledom prije upisa.

**Architecture:** Stranice u `resources/js/pages/monitoring/` su tanke: učitaju podatke preko `@/lib/api` (Faza A; u razvoju radi nad primjerima iz `resources/js/fixtures/`) i slažu komponente iz `resources/js/features/monitoring/`. Sva logika koja odlučuje šta se crta (opseg sati, najbolji sati, linija „sada", dan u toku, dani bez unosa, stanje kalibracije, sažetak CSV pregleda, raščlanjivanje broja) živi u čistim TS funkcijama sa vitest testovima; komponente samo prikazuju rezultat i imaju testove teksta (Testing Library, jsdom). Grafikoni su Recharts, animacije `motion` po `docs/design/MOTION.md` §3.4.

**Tech Stack:** React 19, TypeScript, Inertia 3, Wayfinder, Tailwind v4 (tokeni iz Faze A), shadcn (`@/components/ui`), Recharts, `motion`, vitest + jsdom + `@testing-library/react`.

**Spec:** `docs/SPEC.md` §6.5, §10, §12.1 (ekrani 4 i 5), FR-8–14, NFR-1, NFR-3, NFR-4; `docs/superpowers/specs/2026-12-04-voltis-design.md` §4, §6.1, §6.3, §10, §13; plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 9 (rute, stranice, primjeri) i Task 10 (`lib/api.ts`, `contracts.ts`, `SourceBadge`, store-ovi, tokeni); dizajn `docs/design/export/{moj-krov-1440,moj-krov-390,moj-krov-varijanta-primjer-1440,unos-proizvodnje-1440,unos-proizvodnje-390,stanje-prazno-1440,stanje-prazno-390,stanje-izvor-nedostupan-1440,ds-komponente}.png`, `docs/design/MOTION.md` §1, §3.4, §4, `docs/design/tokens.json`, `docs/design/data/real-data.json` (`roof`, `monitoring`).

## Zahtjev za izmjenu ugovora

Faza A Task 9 Step 2 kaže samo da se `roof.json`, `roofs.json`, `forecast.json`, `daily.json` i `production-preview.json` prave „iz `real-data.json`", a Task 10 samo imenuje TS tipove (`RoofResponse`, `RoofsResponse`, `ForecastResponse`, `DailyResponse`, `ProductionPreviewResponse`). Oblik nije zaključan, a ekrani Moj krov i Unos proizvodnje ga diktiraju. Isti oblik mora implementirati tok `monitoring-api` (i `auth-roofs` za `roof.json`/`roofs.json`), pa ga orkestrator usklađuje sa njihovim planovima **prije Faze A**. Plan ispod pretpostavlja ovaj oblik; ako orkestrator izabere drugi, mijenjaju se samo `features/monitoring/{hourly,daily,calibration,csv-preview}.ts`, `test-utils.tsx` i vrijednosti u testovima.

1. **Tipovi u `resources/js/types/contracts.ts`** (dodati; postojeća imena ostaju):

   ```ts
   export type Freshness = { fetched_at: string | null; stale: boolean };
   export type Calibration = {
       k: Sourced<number | null>;            // src 'voltis'
       deviation_before_pct: number | null;  // calibrations.deviation_before_pct
       deviation_after_pct: number | null;
       window_days: number | null;
       days_with_actual: number;             // dani sa E_a i E_s u posljednjih calibration_max_days dana
       min_days: number;                     // parameters.calibration_min_days
       k_min: number;                        // parameters.calibration_k_min
       k_max: number;                        // parameters.calibration_k_max
       computed_at: string | null;
       next_run_at: string;                  // sljedeće pokretanje RecalibrateRoofs, UTC ISO
   };
   export type MonitoredRoof = {
       id: number;
       label: string;                        // "Parcela 2090/144, Podgorica"
       place: string | null;                 // "kod ugla Dositeja Obradovića i Aerodromske"
       roof_type: 'flat' | 'mono' | 'gable';
       kwp: Sourced<number>;
       tilt_deg: Sourced<number>;
       aspect_deg: Sourced<number>;          // PVGIS konvencija (0 = jug)
       freshness: { forecast: Freshness; satellite: Freshness };
       latest_assessment_id: string | null;
       calibration: Calibration;
   };
   export type RoofResponse = { roof: MonitoredRoof; sources: Record<string, SourceInfo> };
   export type RoofsResponse = { roofs: MonitoredRoof[]; sources: Record<string, SourceInfo> };

   export type ForecastHour = { start: string; kwh: number | null };   // POČETAK sata, UTC ISO
   export type ForecastDay = {
       date: string;                          // lokalni dan Europe/Podgorica, YYYY-MM-DD
       total_kwh: Sourced<number | null>;     // src 'open-meteo-forecast'
       best_hours: { start: string; end: string } | null;   // [start, end), UTC ISO
       hours: ForecastHour[];                 // svi sati lokalnog dana (23–25), [] kad nema podataka
   };
   export type ForecastResponse = {
       roof_id: number;
       k: number | null;                      // kwh u hours i total_kwh su već pomnoženi sa k kad k postoji
       fetched_at: string | null;
       stale: boolean;
       days: ForecastDay[];                   // uvijek tačno 2: danas i sjutra (lokalno)
       sources: Record<string, SourceInfo>;
   };

   export type DailyRow = {
       date: string;                          // lokalni dan
       expected_kwh: number | null;           // zbir kwh_expected, BEZ k
       measured_kwh: number | null;
       measured_partial: boolean;             // dan u toku: zbir do freshness.satellite.fetched_at
       actual_kwh: number | null;
   };
   export type DailyResponse = { roof_id: number; from: string; to: string; days: DailyRow[]; sources: Record<string, SourceInfo> };

   export type ProductionRequest =
       | { day: string; kwh: number; dry_run: boolean }
       | { csv: string; dry_run: boolean };
   export type ProductionError = 'empty_value' | 'bad_date' | 'bad_number' | 'negative' | 'future_day' | 'duplicate_in_file';
   export type ProductionPreviewRow = {
       line: number | null;                   // red u CSV-u (zaglavlje = 1); null za jedan dan
       day: string | null;                    // null kad datum nije čitljiv
       kwh: number | null;
       raw: string | null;                    // izvorni red za greške
       status: 'new' | 'replace' | 'error';
       previous_kwh: number | null;           // za 'replace'
       error: ProductionError | null;
   };
   export type ProductionPreviewResponse = {
       dry_run: boolean;
       rows: ProductionPreviewRow[];
       summary: { new: number; replace: number; error: number; to_write: number };
       written: number;                       // 0 kad dry_run
   };
   ```

2. **Ponašanje endpointa** (za `monitoring-api`): `GET /api/roofs/{roof}/daily?from=YYYY-MM-DD&to=YYYY-MM-DD` (lokalni dani, uključivo); `POST /api/roofs/{roof}/production` prima `ProductionRequest`, `dry_run` je polje tijela (obavezno) i odgovor je uvijek `ProductionPreviewResponse`. `Freshness.stale` računa backend (prijedlog: `fetched_at` stariji od 2 h, tj. dva propuštena pokretanja posla); UI nema svoj prag. Kako backend dolazi do `label` i `place` (nema kolone u `roofs`) odlučuje orkestrator — prijedlog: `Parcela {parcel_no}, {municipality}` iz `buildings_emapa` kad postoji `emapa_building_id`, inače najbliža `addresses.label` u krugu 50 m, inače `Krov {id}`; `place` = `null` kad nema.

3. **Primjeri** (krov 2090/144; `id` = 8; svi trenuci se odnose na `real-data.json` `last_refresh_utc` = `2026-12-04T09:45:49Z`, 10:45 po lokalnom vremenu):
   - `roof.json` = `{ roof, sources }`; `roofs.json` = `{ roofs: [isti roof], sources }`. `roof`: `label` „Parcela 2090/144, Podgorica", `place` = `roof.location_label` bez „Podgorica, " → „kod ugla Dositeja Obradovića i Aerodromske", `roof_type` `gable`, `kwp` 3,9 (`user`), `tilt_deg` 30 (`user`), `aspect_deg` 54 (`emapa`), oba `freshness.*.fetched_at` = `2026-12-04T09:45:49Z`, `stale: false`, `latest_assessment_id` = `id` iz `assess.json`, `calibration` = `{k: {value: null, src: 'voltis'}, deviation_before_pct: null, deviation_after_pct: null, window_days: null, days_with_actual: 0, min_days: 14, k_min: 0.6, k_max: 1.1, computed_at: null, next_run_at: '2026-12-05T02:00:00Z'}`.
   - `forecast.json`: `k: null`, `fetched_at` `2026-12-04T09:45:49Z`, `stale: false`; dva dana `2026-12-04` i `2026-12-05`, svaki sa 24 sata. `real-data.json` `hourly_today_tomorrow[].ts_local` je **kraj** sata (Open-Meteo), pa sat sa početkom `H` dobija `kwh` reda čiji je `ts_local` `H+1`; početak u UTC = lokalno − 1 h (npr. lokalno 2026-12-04 00:00 → `2026-12-03T23:00:00Z`). Za 4.12. sati sa početkom 7–15 imaju 0,1 / 0,439 / 0,973 / 1,432 / 1,75 / 1,869 / 1,702 / 1,216 / 0,466, ostali 0; za 5.12. 0,12 / 0,431 / 1,023 / 1,523 / 1,868 / 1,944 / 1,78 / 1,413 / 0,619, ostali 0, a sat 23 je `null` (nema podatka). `total_kwh` 9,95 i 10,72 (`open-meteo-forecast`); `best_hours` 4.12. `{start: '2026-12-04T10:00:00Z', end: '2026-12-04T13:00:00Z'}`, 5.12. `{start: '2026-12-05T10:00:00Z', end: '2026-12-05T13:00:00Z'}` (`real-data` `best_hours` su krajevi sati 12, 13, 14).
   - `daily.json`: `from` `2026-11-20`, `to` `2026-12-05`, 16 redova iz `monitoring.daily` (`expected_kwh`, `measured_kwh`, `actual_kwh` 1:1; `measured_partial: true` samo za `2026-12-04`).
   - `production-preview.json` (primjer CSV-a, izmišljen kao u dizajnu): `dry_run: true`, `written: 0`, 13 redova, `line` 2–14, dani 21.11.–3.12.2026. redom: 9,1 new; 3,6 new; 3,0 replace (`previous_kwh` 3,2); 10,9; 2,7; 1,4; `2026-11-27` error `empty_value` (`kwh: null`, `raw: '2026-11-27,'`); 1,7; 6,1; 10,8; 11,1; 11,0; 10,9 (svi new). `summary` = `{new: 11, replace: 1, error: 1, to_write: 12}`.

Ako se zahtjev odbije ili promijeni, Task 1 Step 5 to otkriva i tok staje dok orkestrator ne javi oblik.

## Odluke ovog plana

- **Sat se označava početkom.** Stubić „11" je 11:00–12:00 po lokalnom vremenu. Najbolji sati za stvarne podatke su zato „11–14 h", a ne „12–14 h" kao u dizajnu: dizajn je uzeo Open-Meteo krajeve sati, pa bi korisnik koji uključi bojler u 12 h promašio najjači sat.
- **Linija „stvarno" se prekida gdje nema unosa** (`connectNulls={false}`). Varijanta dizajna spaja 26.11. i 28.11., što crta vrijednost koje nema (SPEC §0.3). Isto za ostale linije.
- **Opseg 14/30 dana** = posljednjih 14/30 lokalnih dana zaključno sa sjutra (sjutra ima samo prognozu). Svaki datum opsega ima tačku na osi, i kad nema podataka.
- **`/moj-krov`:** 0 krovova → prazno stanje; 1 → `router.visit` na taj krov (`replace`); 2+ → lista kartica (dizajn nema listu, a demo korisnik ima 8 krovova). Kartica koristi zaglavlje sa ekrana Moj krov.
- **Slike:** sličica krova je isječak iz `docs/design/export/moj-krov-1440.png` (jedina kopija te slike van `voltis.pen`), ista za sve krovove; slika praznog stanja je `docs/design/generated-3.png` (oba „naš rad", `docs/design/ASSETS.md` §2).
- **Izvor ne odgovara** (`stale`): raspored ostaje isti; žuta poruka iznad, čip sa žutom tačkom, na kartici prognoze oznaka „Zastarjelo" i stubići na 50 %. „Pokušaj sada" ponovo učitava podatke (UI ne može pokrenuti posao).
- **Osvježavanje:** krov i prognoza se ponovo učitavaju na 10 min dok je kartica pregledača vidljiva; kad se `fetched_at` promijeni, tačka čipa jednom pulsira (MOTION §3.4).
- **Jedan dan se upisuje odmah** (bez pregleda); kad taj dan već ima unos, ispod polja piše „Već uneseno: 3,2 kWh. Novi unos ga zamjenjuje." CSV uvijek ide kroz pregled (`dry_run: true`), pa upis (`dry_run: false`).
- **Sažet CSV pregled:** prikazuju se svi redovi sa greškom ili izmjenom i prvi novi redovi do ukupno 5, redom iz fajla; „… još N redova" otvara sve. Fajl veći od 1 MB se odbija u pregledaču.
- **Formatiranje datuma je lokalno u toku** (`features/monitoring/format.ts`): dizajn traži „4.12." i „3.12.2026." bez razmaka, a `lib/format.formatDate` Faze A daje `d. M. yyyy.`.

## Global Constraints

- Tok mijenja **samo** `resources/js/pages/monitoring/` i `resources/js/features/monitoring/`. Imena stranica `monitoring/index`, `monitoring/show`, `monitoring/production` se ne mijenjaju (kontrolni test Faze A ih traži). Testovi stoje u `resources/js/features/monitoring/` (nikad u `pages/`, da ih Inertia ne pokupi kao stranice).
- Ne mijenja `package.json`, `resources/js/{types,fixtures,stores,lib,components,layouts}/`, `resources/css/app.css`, rute ni PHP. Nove biblioteke se ne dodaju.
- Tekst za korisnike na crnogorskom (ijekavica); tačni tekstovi su u koracima. Stručni pojam „faktor k" stoji samo uz objašnjenje (SPEC §12.1, dizajn spec §12.2).
- „Nema konstanti u kodu" (SPEC §0.4): 14 dana, granice 0,6–1,1, vrijeme sljedećeg računa i „zastarjelo" dolaze iz API-ja (`calibration.*`, `freshness.*.stale`, `next_run_at`), ne iz koda.
- „Nema izmišljenih vrijednosti" (SPEC §0.3): `null` se prikazuje kao „—" ili stanje, nikad kao 0; linije se ne spajaju preko praznih dana.
- Svaki broj iz izvora ima `<SourceBadge src sources>` (FR-14) tamo gdje ga dizajn ima: ukupno danas/sjutra (`open-meteo-forecast`), očekivano/izmjereno na unosu (`open-meteo-forecast`, `open-meteo-satellite`), faktor k (`voltis`).
- Vrijeme: API daje UTC; sve oznake, „danas", „sjutra" i „sada" se računaju u `Europe/Podgorica` preko `Intl` sa `timeZone`, nikad iz vremenske zone pregledača (dizajn spec §4).
- Brojevi `sr-Latn-ME` (9,95; 1.280). Boje samo iz tokena (Tailwind klase iz Faze A; u Recharts-u `var(--color-…)`), bez heks vrijednosti u kodu.
- Linkovi i API putanje samo preko Wayfinder-a: stranice `@/routes/roofs` (`index`, `show`, `production`), `@/routes` (`map`, `login`, `pack`); API `@/routes/api/roofs` (`index`, `show`, `forecast`, `daily`, `production`).
- Animacije po MOTION §3.4 samo nad `opacity`/`transform`/`pathLength`; uz `prefers-reduced-motion` (`useReducedMotion()` iz `motion`) krajnje stanje odmah, Recharts `isAnimationActive={false}`.
- Raspored: sadržaj `max-w-[1120px]`, na 1440 px kao `moj-krov-1440.png`; na 390 px kao `*-390.png` (jedna kolona, bez sličice, bez dugmeta „Dokumentacija" u zaglavlju, glavno dugme preko cijele širine).

## Review Focus

1. **Pregledač u drugoj vremenskoj zoni ili ponoć u Podgorici** (npr. 23:30 UTC = 00:30 sjutradan lokalno) — „danas", opseg dana i oznake sati moraju biti po `Europe/Podgorica`. → testovi u Task 2 i Task 4.
2. **Novi krov bez ijednog podatka** (`fetched_at: null`, prazni `hours`, prazni `days`) — bez `NaN`, bez praznog grafikona bez objašnjenja; čipovi „čeka prvo povlačenje". → testovi u Task 3 i Task 6.
3. **Unos sa decimalnim zarezom** („3,2", „ 10,84 ", „1.234,5") — korisnik u CG piše zarez; dvosmislen unos se odbija porukom, ne tumači. → test u Task 8.
4. **Istekla sesija ili tuđi krov** (API 401 / 404) — 401 vodi na `/prijava`, 404 prikazuje „Ovaj krov ne postoji ili nije tvoj." umjesto beskonačnog skeleta. → testovi u Task 6.
5. **Dvostruki klik na „Upiši"** — samo jedan zahtjev; dugme je onemogućeno dok zahtjev traje. → testovi u Task 8 i Task 9.

---

### Task 1: Provjera okruženja toka

**Files:** – (samo provjera)

- [ ] **Step 1: Grana i stanje** — `git branch --show-current` = `stream/monitoring-ui`; `git describe --tags --abbrev=0` = `faza-a`; `git status --short` prazno.
- [ ] **Step 2: Testovi Faze A** — `php artisan test --compact` → sve PASS ili SKIPPED (`tok: …`).
- [ ] **Step 3: Wayfinder** — `php artisan wayfinder:generate --with-form --no-interaction`, pa `grep -cE "export const (index|show|forecast|daily|production) " resources/js/routes/api/roofs/index.ts` → `5`; `grep -cE "export const (index|show|production) " resources/js/routes/roofs/index.ts` → `3`; `grep -cE "export const (map|login|pack) " resources/js/routes/index.ts` → `3`.
- [ ] **Step 4: Frontend** — `npm run test`, `npm run types:check`, `npm run build` prolaze.
- [ ] **Step 5: Ugovor odgovara planu**

```bash
grep -cE "export type (MonitoredRoof|Calibration|ForecastDay|DailyRow|ProductionPreviewRow|ProductionRequest)\b" resources/js/types/contracts.ts   # 6
node -e '
const f=require("./resources/js/fixtures/forecast.json"),d=require("./resources/js/fixtures/daily.json"),
p=require("./resources/js/fixtures/production-preview.json"),r=require("./resources/js/fixtures/roof.json");
console.log(f.days[0].date, f.days[0].hours.length, f.days[0].best_hours.start, d.days.length, p.summary.to_write, r.roof.calibration.min_days, r.roof.id)'
# 2026-12-04 24 2026-12-04T10:00:00Z 16 12 14 8
```

Ako bilo šta odstupa: **stani** i `hc send t151 "tok monitoring-ui: oblik primjera ne odgovara planu (<šta>), čekam odluku"`.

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
  - `dayMonthLabel(date: string): string` (`'22.11.'`); `fullDateLabel(date: string): string` (`'3.12.2026.'`)
  - `instantDayMonth(iso: string): string` (`'4.12.'`); `instantFullDate(iso: string): string` (`'3.12.2026.'`); `instantTime(iso: string): string` (`'10:45'`); `instantHour(iso: string): string` (`'11'`)
  - `plural(n: number, forms: { one: string; few: string; other: string }): string` — `Intl.PluralRules('sr-Latn-ME')`, vraća samo oblik riječi
  - `aspectLabel(aspectDeg: number): string` — sektor `Math.floor((aspect + 22.5) / 45)` (mod 8) → `jug, jugozapad, zapad, sjeverozapad, sjever, sjeveroistok, istok, jugoistok`
  - `roofSubtitle(roof: MonitoredRoof): string`
- Produces (`types.ts`): `ResourceState<T> = { data: T | null; error: Error | null; loading: boolean; reload: () => void }`; `DailyRangeDays = 14 | 30`.
- Produces (`test-utils.tsx`): `NOW = new Date('2026-12-04T09:45:49Z')`; `fixNow(at?: Date): void` (`vi.useFakeTimers({ toFake: ['Date'] })` + `vi.setSystemTime`); `stubBrowserApis(): void` (`ResizeObserver` i `window.matchMedia` stubovi za jsdom); `inertiaModuleMock` (`Link` → `<a href>`, `Head` → `null`, `router: { visit: vi.fn() }`); `mockApiGet(byPath: Record<string, unknown>): void` (vrijednost tipa `Error` se baca); tipizovani primjeri `roofFixture: RoofResponse`, `roofsFixture: RoofsResponse`, `forecastFixture: ForecastResponse`, `dailyFixture: DailyResponse`, `previewFixture: ProductionPreviewResponse` (uvoz iz `@/fixtures/*.json` sa `as`).

- [ ] **Step 1: Napiši test koji pada** (`format.test.ts`)

```ts
import { describe, expect, it } from 'vitest';
import { roofFixture } from './test-utils';
import { addDays, aspectLabel, dayMonthLabel, formatDecimal, fullDateLabel, instantDayMonth, instantFullDate,
    instantHour, instantTime, kwhText, localDate, plural, roofSubtitle } from './format';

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
    it('labels days and instants like the design', () => {
        expect(dayMonthLabel('2026-11-22')).toBe('22.11.');
        expect(fullDateLabel('2026-12-03')).toBe('3.12.2026.');
        expect(instantDayMonth('2026-12-04T09:45:49Z')).toBe('4.12.');
        expect(instantFullDate('2026-12-03T13:25:00Z')).toBe('3.12.2026.');
        expect(instantTime('2026-12-04T09:45:49Z')).toBe('10:45');
        expect(instantTime('2026-12-05T02:00:00Z')).toBe('03:00');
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
    it('describes the roof in one line', () => {
        expect(roofSubtitle(roofFixture.roof)).toBe(
            '3,9 kWp · dvovodni krov, nagib 30°, gleda na jugozapad · kod ugla Dositeja Obradovića i Aerodromske');
        expect(roofSubtitle({ ...roofFixture.roof, roof_type: 'flat', tilt_deg: { value: 0, src: 'user' }, place: null }))
            .toBe('3,9 kWp · ravan krov, nagib 0°');
    });
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/format.test.ts` → „Failed to resolve import './format'".

- [ ] **Step 3: Implementiraj `format.ts`, `types.ts`, `test-utils.tsx`**
  - Datumi i sati iz `Intl.DateTimeFormat(..., { timeZone: 'Europe/Podgorica', hourCycle: 'h23' }).formatToParts` i sastavljanje dijelova (`Intl` za `sr-Latn-ME` daje „4. 12." sa razmakom — dizajn ga nema). `localDate` preko `en-CA` formata. `addDays` računa nad `Date.UTC(y, m - 1, d + days)`.
  - `roofSubtitle`: `{kWp} kWp · {tip} krov, nagib {tilt}°[, gleda na {aspectLabel}][ · {place}]`; tip: `flat` → `ravan`, `mono` → `jednovodni`, `gable` → `dvovodni`; „gleda na …" izostaje kad je nagib 0.
  - `kWp` sa `formatDecimal(v, 0, 1)`, nagib cio broj.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add resources/js/features/monitoring && git commit -m "feat(monitoring-ui): Podgorica-time formatting and test helpers"`

---

### Task 3: Satna prognoza i najbolji sati

**Files:**
- Create: `resources/js/features/monitoring/hourly.ts`
- Create: `resources/js/features/monitoring/components/{segmented-control,resource-boundary,hourly-forecast-card}.tsx`
- Test: `resources/js/features/monitoring/hourly.test.ts`, `resources/js/features/monitoring/hourly-forecast-card.test.tsx`

**Interfaces:**
- Consumes: `ForecastDay`, `ForecastResponse` (`@/types/contracts`); `instantHour`, `instantFullDate`, `instantTime`, `kwhText`, `formatDecimal` (Task 2); `SourceBadge` (`@/components/source-badge`).
- Produces:
  - `type HourlyBar = { key: string; x: number; label: string; kwh: number | null; kind: 'past' | 'best' | 'future' }`
  - `type HourlyView = { date: string; bars: HourlyBar[]; best: { x1: number; x2: number; label: string } | null; nowX: number | null; hasData: boolean }`
  - `buildHourlyView(day: ForecastDay, now: Date): HourlyView` — `bars` = sati od prvog do posljednjeg sa `kwh > 0`; `x` = indeks u `bars`; `kind`: `best` ako je početak u `[best_hours.start, best_hours.end)`, inače `past` ako je kraj ≤ `now`, inače `future`; `best.x1 = x prvog − 0,5`, `best.x2 = x posljednjeg + 0,5`, `best.label` = `'{instantHour(start)}–{instantHour(end)} h'`; `nowX` = `x sata koji sadrži now − 0,5 + udio proteklog sata`, `null` kad `now` nije u prikazanim satima; `hasData = hours.length > 0`.
  - `<SegmentedControl<T extends string | number> options={{ value: T; label: string; disabled?: boolean }[]} value onChange label />` — `role="tablist"`, dugmad `role="tab"` sa `aria-selected`; pozadina izabranog klizi (`motion` `layoutId`, 250 ms `--ease-out`).
  - `<ResourceBoundary<T> state={ResourceState<T>} skeletonClassName={string}>{(data: T) => ReactNode}</ResourceBoundary>` — `loading && !data` → shadcn `Skeleton` (`motion-reduce:animate-none`); `error && !data` → poruka „Podaci trenutno nijesu dostupni." + dugme „Pokušaj ponovo" (`state.reload`); inače `children(data)`.
  - `<HourlyForecastCard forecast={ForecastResponse} now={Date} />`

- [ ] **Step 1: Napiši testove koji padaju**

`hourly.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { buildHourlyView } from './hourly';
import { forecastFixture, NOW } from './test-utils';

const [today, tomorrow] = forecastFixture.days;

describe('buildHourlyView', () => {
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
        const view = buildHourlyView({ ...today, hours: [], best_hours: null, total_kwh: { value: null, src: 'open-meteo-forecast' } }, NOW);
        expect(view).toMatchObject({ bars: [], best: null, nowX: null, hasData: false });
    });
    it('keeps unique keys on the 25-hour day', () => {
        const hours = Array.from({ length: 25 }, (_, i) => ({
            start: new Date(Date.UTC(2026, 9, 24, 22 + i)).toISOString(), kwh: i >= 8 && i <= 16 ? 1 : 0 }));
        const view = buildHourlyView({ date: '2026-10-25', hours, best_hours: null, total_kwh: { value: 9, src: 'open-meteo-forecast' } }, NOW);
        expect(new Set(view.bars.map((b) => b.key)).size).toBe(view.bars.length);
        expect(view.bars[0].label).toBe('7');
    });
});
```

(25. 10. 2026. u 03:00 CEST sat se vraća na 02:00 CET; početak `2026-10-24T22:00:00Z` je ponoć, indeks 8 = `2026-10-25T06:00:00Z` = 7 h CET.)

`hourly-forecast-card.test.tsx` (`stubBrowserApis()` u `beforeAll`, `afterEach(cleanup)`, `vi.mock('@inertiajs/react', …inertiaModuleMock)`):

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
    render(<HourlyForecastCard forecast={{ ...forecastFixture, k: 0.92 }} now={NOW} />);
    screen.getByText('kWh po satu · korigovano faktorom k');
});
it('marks a stale forecast', () => {
    render(<HourlyForecastCard forecast={{ ...forecastFixture, stale: true, fetched_at: '2026-12-03T13:25:00Z' }} now={NOW} />);
    screen.getByText('Zastarjelo');
    screen.getByText('podatak od 3.12.2026. u 14:25');
});
it('explains an empty day instead of drawing nothing', () => {
    const empty = { ...forecastFixture.days[0], hours: [], best_hours: null, total_kwh: { value: null, src: 'open-meteo-forecast' } };
    render(<HourlyForecastCard forecast={{ ...forecastFixture, days: [empty, empty], fetched_at: null }} now={NOW} />);
    screen.getByText('Prognoza stiže u roku od sat vremena od čuvanja krova.');
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/hourly` → „Failed to resolve import".

- [ ] **Step 3: Implementiraj `hourly.ts` i komponente** (izgled `moj-krov-1440.png`, `moj-krov-390.png`, `stanje-izvor-nedostupan-1440.png`)
  - Kartica: naslov „Prognoza proizvodnje po satima"; podnaslov „kWh po satu · još nije prilagođeno tvom krovu" (`k === null`) ili „kWh po satu · korigovano faktorom k"; kad je `stale`: podnaslov „podatak od {instantFullDate} u {instantTime}" i oznaka „Zastarjelo" (`bg-warning-soft text-warning`, mono, velika slova kroz CSS). `SegmentedControl` „Danas" / „Sjutra" (dan bez `hours` je `disabled` osim izabranog).
  - Grafikon (Recharts `BarChart`, numerička `XAxis` nad `x`, `domain [-0.5, n - 0.5]`, oznake iz `label`; visina 240 px, na < 640 px 200 px): `Bar` sa `Cell` boje `past` `var(--color-ink-200)`, `future` `var(--color-ink-300)`, `best` `var(--color-sun-500)`; oznaka ose najboljeg sata `font-semibold` `var(--color-sun-700)`; `ReferenceArea` `best.x1–x2` `var(--color-sun-100)`; `ReferenceLine x={nowX}` `var(--color-ink-900)`. `stale` → stubići `fillOpacity 0.5`. Bez podataka: tekst „Prognoza stiže u roku od sat vremena od čuvanja krova."; podaci postoje, a svi su 0: „Za ovaj dan se ne očekuje proizvodnja.".
  - Desni panel (ispod grafikona na telefonu): „Najbolji sati za potrošnju" (ikonica sunca, `bg-accent`), veliko `best.label` (`font-display`), „Uključi bojler, veš-mašinu ili punjenje auta u ovom periodu."; bez `best`: „Za ovaj dan nema izraženih sunčanih sati.". Redovi „Danas ukupno" / „Sjutra ukupno" sa `kwhText(total_kwh.value)` (mono) i `<SourceBadge src={total_kwh.src} sources={forecast.sources} />`.
  - `<figure>` sa sr-only `<figcaption>`: „Prognoza za {dayMonthLabel}: ukupno {kwhText}, najbolji sati {best.label}." (bez najboljih sati: samo do „ukupno …").
  - Pokret (MOTION §3.4): stubići `animationDuration={400}`; pojas najboljih sati kao `ReferenceArea shape` = `motion.rect` `opacity 0 → 1`, 200 ms, kašnjenje 400 ms; promjena dana: sadržaj grafikona `opacity` 150 ms (`key` = datum); linija „sada" bez animacije. Reduced motion: sve odmah.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): hourly forecast with best hours`

---

### Task 4: Dnevni grafikon očekivano / izmjereno / stvarno

**Files:**
- Create: `resources/js/features/monitoring/daily.ts`
- Create: `resources/js/features/monitoring/components/daily-chart-card.tsx`
- Test: `resources/js/features/monitoring/daily.test.ts`, `resources/js/features/monitoring/daily-chart-card.test.tsx`

**Interfaces:**
- Consumes: `DailyResponse`, `DailyRow`; `localDate`, `addDays`, `dayMonthLabel`, `instantTime`, `kwhText`, `formatDecimal`, `plural` (Task 2); `SegmentedControl` (Task 3); `production` iz `@/routes/roofs`.
- Produces:
  - `dailyRange(days: DailyRangeDays, now: Date): { from: string; to: string }` — `to = addDays(localDate(now), 1)`, `from = addDays(to, -(days - 1))`
  - `type DailyPoint = { date: string; label: string; expected: number | null; measured: number | null; measuredPartial: number | null; measuredLink: number | null; actual: number | null }`
  - `buildDailyView(response: DailyResponse, range: { from: string; to: string }, now: Date, satelliteFetchedAt: string | null): { points: DailyPoint[]; hasActual: boolean; todayNote: string | null; missingActualDays: string[] }`
    - jedna tačka po datumu opsega (redovi van opsega se odbacuju — u razvoju `lib/api` vraća cijeli primjer); datum bez reda → sve `null`;
    - `measured` samo za pune dane; dan sa `measured_partial` ide u `measuredPartial`, a `measuredLink` ima vrijednost samo za njega i prethodni dan sa `measured` (tačkasta spojnica);
    - `todayNote` kad današnji red ima `measured_partial` i `measured_kwh`: „{d.M.} je dan u toku: izmjereno {kwh bez jedinice} kWh je zbir do {instantTime(satelliteFetchedAt)}." + „ Za {sjutra d.M.} postoji samo prognoza." kad sjutrašnji red ima `expected_kwh` i nema `measured_kwh`;
    - `missingActualDays`: kad `hasActual`, datumi prije današnjeg, od prvog datuma sa `actual` naovamo, bez `actual`.
  - `<DailyChartCard roofId={number} daily={DailyResponse} range={DailyRangeDays} onRangeChange={(r: DailyRangeDays) => void} satelliteFetchedAt={string | null} now={Date} />`

- [ ] **Step 1: Napiši testove koji padaju**

`daily.test.ts`:

```ts
const range14 = dailyRange(14, NOW);
const withActual = (): DailyResponse => ({
    ...dailyFixture,
    days: dailyFixture.days.map((d) => ({ ...d, actual_kwh: ({
        '2026-11-22': 3.6, '2026-11-23': 3.0, '2026-11-24': 10.9, '2026-11-25': 2.7, '2026-11-26': 1.4,
        '2026-11-28': 1.8, '2026-11-29': 6.1, '2026-11-30': 10.8, '2026-12-01': 11.1, '2026-12-02': 11.0, '2026-12-03': 10.9,
    } as Record<string, number>)[d.date] ?? null })),
});

it('ranges over the Podgorica calendar', () => {
    expect(range14).toEqual({ from: '2026-11-22', to: '2026-12-05' });
    expect(dailyRange(30, NOW)).toEqual({ from: '2026-11-06', to: '2026-12-05' });
    expect(dailyRange(14, new Date('2026-12-04T23:30:00Z'))).toEqual({ from: '2026-11-23', to: '2026-12-06' });
});
it('builds 14 days with the day in progress', () => {
    const view = buildDailyView(dailyFixture, range14, NOW, '2026-12-04T09:45:49Z');
    expect(view.points).toHaveLength(14);
    expect(view.points[0]).toEqual({ date: '2026-11-22', label: '22.11.', expected: 2.56, measured: 3.94,
        measuredPartial: null, measuredLink: null, actual: null });
    const byDate = Object.fromEntries(view.points.map((p) => [p.date, p]));
    expect(byDate['2026-12-04']).toMatchObject({ expected: 9.95, measured: null, measuredPartial: 1.69, measuredLink: 1.69 });
    expect(byDate['2026-12-03']).toMatchObject({ measured: 11.8, measuredLink: 11.8 });
    expect(byDate['2026-12-05']).toMatchObject({ expected: 10.72, measured: null, measuredLink: null });
    expect(view.hasActual).toBe(false);
    expect(view.missingActualDays).toEqual([]);
    expect(view.todayNote).toBe('4.12. je dan u toku: izmjereno 1,69 kWh je zbir do 10:45. Za 5.12. postoji samo prognoza.');
});
it('keeps empty dates on the 30 day axis', () => {
    const view = buildDailyView(dailyFixture, dailyRange(30, NOW), NOW, '2026-12-04T09:45:49Z');
    expect(view.points).toHaveLength(30);
    expect(view.points[0]).toMatchObject({ date: '2026-11-06', expected: null, measured: null, actual: null });
    expect(view.points[14]).toMatchObject({ date: '2026-11-20', expected: 6.3 });
});
it('finds days without an actual entry', () => {
    const view = buildDailyView(withActual(), range14, NOW, '2026-12-04T09:45:49Z');
    expect(view.hasActual).toBe(true);
    expect(view.missingActualDays).toEqual(['2026-11-27']);
    expect(view.points.find((p) => p.date === '2026-11-27')?.actual).toBeNull();
});
```

`daily-chart-card.test.tsx` (isti `beforeAll`/`afterEach`/mock kao Task 3; `withActual` iz `daily.test.ts` premjesti u `test-utils.tsx` kao `dailyWithActual()`):

```ts
it('invites the first entry while there is none', () => {
    render(<DailyChartCard roofId={8} daily={dailyFixture} range={14} onRangeChange={vi.fn()} satelliteFetchedAt="2026-12-04T09:45:49Z" now={NOW} />);
    screen.getByText('Očekivano, izmjereno, stvarno');
    screen.getByText('stvarno (još nema unosa)');
    screen.getByText('4.12. je dan u toku: izmjereno 1,69 kWh je zbir do 10:45. Za 5.12. postoji samo prognoza.');
    screen.getByText('Još nema unosa stvarne proizvodnje');
    expect(screen.getByRole('link', { name: 'Unesi proizvodnju' }).getAttribute('href')).toBe('/moj-krov/8/unos');
    expect(screen.getAllByRole('row')).toHaveLength(15);   // sr-only tabela: zaglavlje + 14 dana
});
it('points at a missing day once entries exist', () => {
    render(<DailyChartCard roofId={8} daily={dailyWithActual()} range={14} onRangeChange={vi.fn()} satelliteFetchedAt="2026-12-04T09:45:49Z" now={NOW} />);
    screen.getByText('stvarno (tvoj unos)');
    screen.getByText('Za 27.11. nema unosa stvarne proizvodnje.');
    expect(screen.getByRole('link', { name: 'Unesi' }).getAttribute('href')).toBe('/moj-krov/8/unos?dan=2026-11-27');
    expect(screen.queryByText('Još nema unosa stvarne proizvodnje')).toBeNull();
});
it('asks for the 30 day range', () => {
    const onRangeChange = vi.fn();
    render(<DailyChartCard roofId={8} daily={dailyFixture} range={14} onRangeChange={onRangeChange} satelliteFetchedAt={null} now={NOW} />);
    fireEvent.click(screen.getByRole('tab', { name: '30 dana' }));
    expect(onRangeChange).toHaveBeenCalledWith(30);
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/daily`

- [ ] **Step 3: Implementiraj** (izgled `moj-krov-1440.png`, varijanta `moj-krov-varijanta-primjer-1440.png`; oznaka „PRIMJER" iz dizajna se ne prikazuje)
  - Zaglavlje: „Očekivano, izmjereno, stvarno", „kWh dnevno", `SegmentedControl` „14 dana" / „30 dana". Legenda (HTML, ne Recharts): „očekivano (prognoza)" isprekidano `series-expected`, „izmjereno (satelit)" puno `series-measured`, „stvarno (tvoj unos)" `series-actual` ili prigušeno „stvarno (još nema unosa)".
  - Recharts `LineChart` (280 px; 220 px na < 640 px), `XAxis dataKey="label"` sa najviše 7 oznaka na desktopu i 5 na telefonu, `YAxis` cijeli brojevi: `expected` `strokeDasharray="6 4"`; `measured` puna; `measuredLink` `strokeDasharray="2 4"` iste boje; `measuredPartial` samo tačka (šuplji krug r 5, bijela ispuna); `actual` sa tačkama r 3; sve `connectNulls={false}`, bez tačaka osim navedenih.
  - Ispod: `todayNote`; kad `hasActual` i ima `missingActualDays`: „Za {d.M.} nema unosa stvarne proizvodnje." (dva dana: „Za 27.11. i 29.11. …"; više: „Za 27.11., 29.11. i još N {plural dan} …") + link „Unesi" na `production.url(roofId, { query: { dan: <posljednji nedostajući> } })`; kad nema unosa: kutija `bg-accent` „Još nema unosa stvarne proizvodnje" / „Linija „stvarno" se pojavljuje kad uneseš prvi dan. Dovoljno je očitati dnevnu proizvodnju sa invertera." / dugme-link „Unesi proizvodnju" (`production.url(roofId)`).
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
- Consumes: `Calibration`, `SourceInfo`; `formatDecimal`, `plural`, `instantTime`, `instantDayMonth` (Task 2); `production` iz `@/routes/roofs`.
- Produces:
  - `nextRunLabel(nextRunAt: string, now: Date): string` — do 24 h od `now`: `'noćas u {HH:MM}'`, inače `'{d.M.} u {HH:MM}'`
  - `describeCalibration(c: Calibration, now: Date)` →
    `{ state: 'collecting'; entered: number; required: number; progress: number; boundsLabel: string }`
    | `{ state: 'pending'; entered: number; required: number; nextRun: string }` (dovoljno dana, `k` još `null`)
    | `{ state: 'ready'; k: number; kLabel: string; summary: string; deviationBefore: string; deviationAfter: string; windowLabel: string; boundsLabel: string; nextRun: string }`
    — `progress = min(entered / required, 1)`; `boundsLabel` `'0,6–1,1'` (`formatDecimal(_, 1, 2)`); `kLabel` dvije decimale; `summary`: razlika `round(|1 − k| · 100)`, `k < 1` → `'Krov daje oko {n} % manje od modela.'`, `k > 1` → `'… više …'`, 0 → `'Krov daje koliko i model.'`; odstupanja `'{1 decimala} %'` ili `'—'`; `windowLabel` `'{n} {plural dan}'`.
  - `<CountUp value={number} from={number} decimals={number} durationMs={number} />` — prikazani broj `aria-hidden`, krajnja vrijednost u sr-only tekstu; reduced motion → odmah.
  - `<CalibrationCard roofId={number} calibration={Calibration} sources={Record<string, SourceInfo>} now={Date} />`

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const base = roofFixture.roof.calibration;
it('collects days before k exists', () => {
    expect(describeCalibration(base, NOW)).toEqual({ state: 'collecting', entered: 0, required: 14, progress: 0, boundsLabel: '0,6–1,1' });
});
it('waits for tonight once enough days exist', () => {
    expect(describeCalibration({ ...base, days_with_actual: 15 }, NOW)).toEqual({ state: 'pending', entered: 15, required: 14, nextRun: 'noćas u 03:00' });
});
it('explains a ready factor', () => {
    const ready = { ...base, k: { value: 0.92, src: 'voltis' }, deviation_before_pct: 9.1, deviation_after_pct: 2.4, window_days: 21, days_with_actual: 21 };
    expect(describeCalibration(ready, NOW)).toEqual({ state: 'ready', k: 0.92, kLabel: '0,92',
        summary: 'Krov daje oko 8 % manje od modela.', deviationBefore: '9,1 %', deviationAfter: '2,4 %',
        windowLabel: '21 dan', boundsLabel: '0,6–1,1', nextRun: 'noćas u 03:00' });
    expect(describeCalibration({ ...ready, k: { value: 1.05, src: 'voltis' } }, NOW)).toMatchObject({ summary: 'Krov daje oko 5 % više od modela.' });
    expect(describeCalibration({ ...ready, k: { value: 0.998, src: 'voltis' } }, NOW)).toMatchObject({ summary: 'Krov daje koliko i model.' });
});
it('dates a run more than a day away', () => {
    expect(nextRunLabel('2026-12-07T02:00:00Z', NOW)).toBe('7.12. u 03:00');
});
```

`calibration-card.test.tsx`: stanje `collecting` prikazuje „Kalibracija ovog krova", „Koliko se tvoj krov razlikuje od modela.", „Nema dovoljno podataka", „Faktor k poredi tvoju stvarnu proizvodnju sa satelitskim mjerenjem i tako prilagođava prognozu tvom krovu. Treba najmanje 14 dana unosa.", „uneseno 0 od 14 dana", „granice k: 0,6–1,1" i link „Unesi proizvodnju" sa `href` `/moj-krov/8/unos`; stanje `ready` prikazuje „0,92" (sr-only), „Krov daje oko 8 % manje od modela. Faktor se računa naspram satelita, da greška prognoze ne uđe u njega.", „Odstupanje prije kalibracije" / „9,1 %", „Odstupanje poslije" / „2,4 %", „Prozor" / „21 dan", „Granice faktora" / „0,6–1,1", „Sljedeći račun" / „noćas u 03:00"; stanje `pending` prikazuje „Dovoljno podataka — faktor se računa noćas u 03:00.".

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/calibration`
- [ ] **Step 3: Implementiraj** (izgled desna kartica u `moj-krov-1440.png` i `moj-krov-varijanta-primjer-1440.png`)
  - `collecting`/`pending`: „k = —" (mono), traka napretka (`bg-ink-200` sa `bg-sun-500`, `scaleX` = `progress`, 300 ms pri promjeni), red „uneseno {entered} od {required} dana" i „granice k: {boundsLabel}", dugme-link sa obrubom „+ Unesi proizvodnju".
  - `ready`: „k =" + veliki broj (`font-display`, `CountUp` od 1,00 do `k`, 600 ms) + `<SourceBadge src={calibration.k.src} sources={sources} />`; `summary` + „ Faktor se računa naspram satelita, da greška prognoze ne uđe u njega."; pet redova (labela lijevo, vrijednost mono desno).
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): calibration card`

---

### Task 6: Stranica Moj krov (`/moj-krov/{roof}`)

**Files:**
- Create: `resources/js/features/monitoring/api.ts`, `resources/js/features/monitoring/use-api-resource.ts`
- Create: `resources/js/features/monitoring/components/{roof-header,freshness-chips,stale-banner}.tsx`
- Create: `resources/js/features/monitoring/assets/roof-thumb.png`
- Modify: `resources/js/pages/monitoring/show.tsx` (ljuštura Faze A)
- Test: `resources/js/features/monitoring/use-api-resource.test.tsx`, `resources/js/features/monitoring/show-page.test.tsx`

**Interfaces:**
- Consumes: `apiGet`, `apiPost`, `ApiError` (`@/lib/api`); `index`, `show`, `forecast`, `daily`, `production` (`@/routes/api/roofs`); `show`, `production` (`@/routes/roofs`); `login`, `pack` (`@/routes`); kartice iz Task 3–5; `dailyRange` (Task 4).
- Produces:
  - `api.ts`: `fetchRoofs(): Promise<RoofsResponse>`; `fetchRoof(roofId: number): Promise<RoofResponse>`; `fetchForecast(roofId: number): Promise<ForecastResponse>`; `fetchDaily(roofId: number, from: string, to: string): Promise<DailyResponse>` (`apiGet(daily.url(roofId), { from, to })`); `postProduction(roofId: number, body: ProductionRequest): Promise<ProductionPreviewResponse>`.
  - `useApiResource<T>(load: () => Promise<T>, deps: unknown[], options?: { refreshMs?: number }): ResourceState<T>` — pri promjeni `deps` učitava ponovo; greška pri ponovnom učitavanju čuva stare `data`; `refreshMs` ponavlja samo dok je `document.visibilityState === 'visible'`; `ApiError` sa `status === 401` → `router.visit(login.url())`.
  - `<RoofHeader roof={MonitoredRoof} eyebrow={string} actions={ReactNode} />`, `<FreshnessChips freshness={MonitoredRoof['freshness']} />`, `<StaleBanner freshness={MonitoredRoof['freshness']} onRetry={() => void} />` (ne renderuje ništa kad ništa nije `stale`).

- [ ] **Step 1: Napiši testove koji padaju**

`use-api-resource.test.tsx` (`renderHook`, `waitFor`):
- `it('loads and reloads')` — `load` vraća 1 pa 2; poslije `reload()` `data === 2`.
- `it('keeps old data when a reload fails')` — drugi poziv baca `new Error('x')`; `data === 1`, `error` postavljen.
- `it('sends an expired session to login')` — `load` baca `new ApiError(401, 'Unauthenticated')` (konstruktor iz `@/lib/api`); `router.visit` pozvan sa `'/prijava'`.
- `it('refreshes only while visible')` — `vi.useFakeTimers()`, `refreshMs: 600000`; `advanceTimersByTime(600000)` → 2 poziva; `document.visibilityState` = `'hidden'` (`Object.defineProperty`) → poslije još 600000 i dalje 2.

`show-page.test.tsx` (`fixNow()`, `stubBrowserApis()`, `vi.mock('@/lib/api', async (orig) => ({ ...(await orig()), apiGet: vi.fn(), apiPost: vi.fn() }))`, mock `@inertiajs/react`):

```ts
beforeEach(() => mockApiGet({ '/api/roofs/8': roofFixture, '/api/roofs/8/forecast': forecastFixture, '/api/roofs/8/daily': dailyFixture }));

it('renders the monitored roof', async () => {
    render(<Show roof={8} />);
    await screen.findByText('Parcela 2090/144, Podgorica');
    screen.getByText('3,9 kWp · dvovodni krov, nagib 30°, gleda na jugozapad · kod ugla Dositeja Obradovića i Aerodromske');
    screen.getByText('prognoza · osvježeno 4.12. u 10:45');
    screen.getByText('satelit · osvježeno 4.12. u 10:45');
    await screen.findByText('11–14 h');
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', { from: '2026-11-22', to: '2026-12-05' });
    expect(screen.getByRole('link', { name: 'Dokumentacija' }).getAttribute('href')).toBe(`/dokumentacija/${roofFixture.roof.latest_assessment_id}`);
    expect(screen.getAllByRole('link', { name: /Unesi proizvodnju/ })[0].getAttribute('href')).toBe('/moj-krov/8/unos');
});
it('loads 30 days on request', async () => {
    render(<Show roof={8} />);
    fireEvent.click(await screen.findByRole('tab', { name: '30 dana' }));
    await waitFor(() => expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', { from: '2026-11-06', to: '2026-12-05' }));
});
it('warns when the forecast source is stale', async () => {
    const stale = structuredClone(roofFixture);
    stale.roof.freshness.forecast = { fetched_at: '2026-12-03T13:25:00Z', stale: true };
    mockApiGet({ '/api/roofs/8': stale, '/api/roofs/8/forecast': forecastFixture, '/api/roofs/8/daily': dailyFixture });
    render(<Show roof={8} />);
    await screen.findByText('Open-Meteo trenutno ne odgovara');
    screen.getByText('Prikazujemo posljednji podatak od 3.12.2026. u 14:25. Pokušavamo ponovo svakog sata i ništa ne izmišljamo.');
    screen.getByText('prognoza · posljednji podatak 3.12. u 14:25');
});
it('waits for the first fetch of a new roof', async () => {
    const fresh = structuredClone(roofFixture);
    fresh.roof.freshness = { forecast: { fetched_at: null, stale: false }, satellite: { fetched_at: null, stale: false } };
    mockApiGet({ '/api/roofs/8': fresh, '/api/roofs/8/forecast': { ...forecastFixture, fetched_at: null, days: [] },
        '/api/roofs/8/daily': { ...dailyFixture, days: [] } });
    render(<Show roof={8} />);
    await screen.findByText('prognoza · čeka prvo povlačenje');
    screen.getByText('Još nema dnevnih podataka. Prvi stižu u roku od sat vremena.');
    expect(document.body.textContent).not.toContain('NaN');
});
it('says when the roof is not yours', async () => {
    mockApiGet({ '/api/roofs/8': new ApiError(404, 'Not Found'), '/api/roofs/8/forecast': new ApiError(404, 'Not Found'),
        '/api/roofs/8/daily': new ApiError(404, 'Not Found') });
    render(<Show roof={8} />);
    await screen.findByText('Ovaj krov ne postoji ili nije tvoj.');
    expect(screen.getByRole('link', { name: 'Moji krovovi' }).getAttribute('href')).toBe('/moj-krov');
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/use-api-resource.test.tsx resources/js/features/monitoring/show-page.test.tsx`

- [ ] **Step 3: Sličica** — `sips -c 92 148 --cropOffset 128 160 docs/design/export/moj-krov-1440.png --out resources/js/features/monitoring/assets/roof-thumb.png`; otvori fajl i provjeri da je na njemu samo kuća (148 × 92).

- [ ] **Step 4: Implementiraj** (izgled `moj-krov-1440.png`, `moj-krov-390.png`, gornji dio `stanje-izvor-nedostupan-1440.png`)
  - `Show({ roof })`: `<Head title="Moj krov" />`; `roofState = useApiResource(() => fetchRoof(id), [id], { refreshMs: 600000 })`, `forecastState` isto, `range` (`useState<DailyRangeDays>(14)`), `dailyState = useApiResource(() => fetchDaily(id, …dailyRange(range, new Date())), [id, range])`. `now = new Date()` pri svakom renderu.
  - Zaglavlje (`RoofHeader`): sličica `roof-thumb.png` (148 × 92, `rounded-md`, skrivena < 640 px), eyebrow „Moj krov · Praćenje" (mono, velika slova kroz CSS), H1 `roof.label` (`font-display`), `roofSubtitle`; akcije: primarno „+ Unesi proizvodnju" (`Link` na `production.url(id)`), sa obrubom „Dokumentacija" (`pack.url(latest_assessment_id)`, samo kad postoji, skriveno < 640 px). Na telefonu primarno dugme preko cijele širine ispod naslova.
  - `FreshnessChips`: dva mono čipa sa tačkom — `fetched_at && !stale`: zelena tačka (`bg-success`), „{sloj} · osvježeno {instantDayMonth} u {instantTime}"; `stale`: žuta (`bg-sun-500`), „{sloj} · posljednji podatak {instantDayMonth} u {instantTime}"; `null`: siva (`bg-ink-300`), „{sloj} · čeka prvo povlačenje". Slojevi „prognoza", „satelit". Kad se `fetched_at` promijeni dok je stranica otvorena, tačka jednom `scale 1 → 1,6 → 1` (400 ms).
  - `StaleBanner` (iznad čipova; `bg-warning-soft`, ikonica sata): „Open-Meteo trenutno ne odgovara" / „Prikazujemo posljednji podatak od {instantFullDate} u {instantTime}. Pokušavamo ponovo svakog sata i ništa ne izmišljamo." (stariji od dva `stale` `fetched_at`) / dugme „Pokušaj sada" → `reload` sva tri resursa.
  - Raspored: kartica prognoze preko cijele širine (`ResourceBoundary` + `HourlyForecastCard`); ispod `lg:grid-cols-[1fr_360px] gap-6`: `DailyChartCard` (`satelliteFetchedAt = roof.freshness.satellite.fetched_at`; prazni `days` → „Još nema dnevnih podataka. Prvi stižu u roku od sat vremena.") i `CalibrationCard`. Kartice `bg-card rounded-lg border shadow-sm p-6`.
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
- Consumes: `fetchRoofs`, `useApiResource` (Task 6); `RoofHeader`, `FreshnessChips` (Task 6); `useChatStore` (`@/stores/chat`, akcija `setOpen`); `map` (`@/routes`), `show` (`@/routes/roofs`).
- Produces: `<RoofCard roof={MonitoredRoof} />`, `<EmptyState />`.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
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
it('goes straight to the only roof', async () => {
    mockApiGet({ '/api/roofs': roofsFixture });
    render(<Index />);
    await waitFor(() => expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/moj-krov/8', { replace: true }));
});
it('lists several roofs', async () => {
    const second = { ...roofsFixture.roofs[0], id: 9, label: 'Krov 9' };
    mockApiGet({ '/api/roofs': { ...roofsFixture, roofs: [roofsFixture.roofs[0], second] } });
    render(<Index />);
    await screen.findByText('Moji krovovi');
    expect(screen.getByRole('link', { name: /Krov 9/ }).getAttribute('href')).toBe('/moj-krov/9');
    expect(screen.getAllByText('prognoza · osvježeno 4.12. u 10:45')).toHaveLength(2);
});
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/index-page.test.tsx`
- [ ] **Step 3: Slika** — `sips -s format jpeg -s formatOptions 80 -Z 1120 docs/design/generated-3.png --out resources/js/features/monitoring/assets/empty-roof.jpg`
- [ ] **Step 4: Implementiraj** (izgled `stanje-prazno-1440.png`, `stanje-prazno-390.png`)
  - `Index()`: `<Head title="Moj krov" />`; `useApiResource(fetchRoofs, [])`; 0 → `EmptyState`; 1 → `router.visit(show.url(id), { replace: true })` u efektu (do tada skelet); 2+ → eyebrow „Moj krov", H1 „Moji krovovi", mreža `RoofCard` (1 kolona, `md:grid-cols-2`).
  - `EmptyState`: slika `empty-roof.jpg` (560 × 230, `object-cover`, `rounded-lg`; na telefonu puna širina), ikonica kuće sa plusom u `bg-accent` kvadratu, H2 „Još nemaš sačuvan krov" (`font-display`), tekst iznad, dugmad „Procijeni krov na mapi →" (primarno, `Link` na `map.url()`) i „Pitaj Voltis asistenta" (sa obrubom, ikonica oblačića; `useChatStore.getState().setOpen(true)` pa `router.visit(map.url())`). Na telefonu dugmad jedno ispod drugog, puna širina.
  - `RoofCard`: cijela kartica je `Link` na `show.url(id)`; sličica, `label`, `roofSubtitle`, `FreshnessChips`.
- [ ] **Step 5: Pokreni — PASS**
- [ ] **Step 6: Commit** — `feat(monitoring-ui): roof list and empty state`

---

### Task 8: Unos jednog dana (`/moj-krov/{roof}/unos`)

**Files:**
- Create: `resources/js/features/monitoring/production-input.ts`
- Create: `resources/js/features/monitoring/components/{single-day-form,write-result-message}.tsx`
- Modify: `resources/js/pages/monitoring/production.tsx`
- Test: `resources/js/features/monitoring/production-input.test.ts`, `resources/js/features/monitoring/single-day-form.test.tsx`, `resources/js/features/monitoring/production-page.test.tsx`

**Interfaces:**
- Consumes: `fetchRoof`, `fetchDaily`, `postProduction`, `useApiResource` (Task 6); `localDate`, `addDays`, `kwhText`, `plural`, `fullDateLabel` (Task 2); `nextRunLabel` (Task 5); `show` (`@/routes/roofs`).
- Produces:
  - `parseKwh(input: string): { ok: true; value: number } | { ok: false; error: 'empty' | 'not_a_number' | 'negative' }`
  - `KWH_INPUT_MESSAGES: Record<'empty' | 'not_a_number' | 'negative' | 'future', string>`
  - `initialEntryDay(search: string, now: Date): string` — `?dan=YYYY-MM-DD` ako je ispravan i ≤ danas, inače juče
  - `<WriteResultMessage written={number} nextRunAt={string} now={Date} roofId={number} />`
  - `<SingleDayForm roofId={number} now={Date} initialDay={string} sources={Record<string, SourceInfo>} onWritten={(r: ProductionPreviewResponse) => void} />`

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
```

`single-day-form.test.tsx` (`mockApiGet({ '/api/roofs/8/daily': dailyFixture })`, `vi.mocked(apiPost)`):

```ts
it('compares with expected and measured for the chosen day', async () => {
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" sources={dailyFixture.sources} onWritten={vi.fn()} />);
    await screen.findByText('10,84 kWh');
    screen.getByText('11,8 kWh');
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', { from: '2026-12-03', to: '2026-12-03' });
});
it('writes one day once, even on a double click', async () => {
    let resolve!: (v: unknown) => void;
    vi.mocked(apiPost).mockReturnValue(new Promise((r) => { resolve = r; }));
    const onWritten = vi.fn();
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" sources={dailyFixture.sources} onWritten={onWritten} />);
    fireEvent.change(screen.getByLabelText('Proizvodnja tog dana'), { target: { value: '3,2' } });
    const button = screen.getByRole('button', { name: 'Upiši dan' });
    fireEvent.click(button);
    fireEvent.click(button);
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(apiPost)).toHaveBeenCalledWith('/api/roofs/8/production', { day: '2026-12-03', kwh: 3.2, dry_run: false });
    expect((button as HTMLButtonElement).disabled).toBe(true);
    resolve({ ...previewFixture, dry_run: false, written: 1 });
    await waitFor(() => expect(onWritten).toHaveBeenCalled());
});
it('explains bad input without sending', () => {
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" sources={dailyFixture.sources} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('Proizvodnja tog dana'), { target: { value: '1.234,5' } });
    fireEvent.click(screen.getByRole('button', { name: 'Upiši dan' }));
    screen.getByText('Upiši broj, npr. 9,1.');
    expect(vi.mocked(apiPost)).not.toHaveBeenCalled();
});
it('warns before replacing an earlier entry', async () => {
    const daily = { ...dailyFixture, days: dailyFixture.days.map((d) => d.date === '2026-12-03' ? { ...d, actual_kwh: 3.2 } : d) };
    mockApiGet({ '/api/roofs/8/daily': daily });
    render(<SingleDayForm roofId={8} now={NOW} initialDay="2026-12-03" sources={dailyFixture.sources} onWritten={vi.fn()} />);
    await screen.findByText('Već uneseno: 3,2 kWh. Novi unos ga zamjenjuje.');
});
```

`production-page.test.tsx`: zaglavlje „Unos stvarne proizvodnje" i „Parcela 2090/144, Podgorica · dnevna proizvodnja sa invertera ili brojila"; eyebrow link „Moj krov" vodi na `/moj-krov/8`; `WriteResultMessage` sa `written` 1, 3 i 13 daje „Upisan 1 dan proizvodnje", „Upisana 3 dana proizvodnje", „Upisano 13 dana proizvodnje" i uvijek „Kalibracija se računa noćas u 03:00." (`nextRunAt` `2026-12-05T02:00:00Z`).

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/monitoring/production-input.test.ts resources/js/features/monitoring/single-day-form.test.tsx resources/js/features/monitoring/production-page.test.tsx`
- [ ] **Step 3: Implementiraj** (izgled lijeva kartica `unos-proizvodnje-1440.png`, `unos-proizvodnje-390.png`)
  - `parseKwh`: `trim`; prazno → `empty`; samo cifre sa najviše jednim separatorom (`,` ili `.`) i decimalama (`/^-?\d+([.,]\d+)?$/`), inače `not_a_number`; zarez → tačka; `< 0` → `negative`. Poruke: `empty` „Upiši proizvodnju za taj dan.", `not_a_number` „Upiši broj, npr. 9,1.", `negative` „Proizvodnja ne može biti negativna.", `future` „Datum ne može biti u budućnosti.".
  - `SingleDayForm`: naslov „Jedan dan", „Brzi ručni unos."; „Datum" (shadcn `Input type="date"` sa ikonicom kalendara, `max` = danas lokalno); „Proizvodnja tog dana" (`inputMode="decimal"`, placeholder „kWh za taj dan", sufiks „kWh", pomoćni tekst „Očitaj dnevnu proizvodnju sa invertera."); pri promjeni datuma `fetchDaily(roofId, day, day)` i red tog datuma iz odgovora: „Očekivano tog dana" `kwhText(expected_kwh)` + `SourceBadge src="open-meteo-forecast"`, „Izmjereno (satelit)" `kwhText(measured_kwh)` + `SourceBadge src="open-meteo-satellite"`; kad red ima `actual_kwh`: „Već uneseno: {formatDecimal(_, 1, 2)} kWh. Novi unos ga zamjenjuje."; dugme „Upiši dan" (puna širina, primarno). Dok zahtjev traje: dugme `disabled` i drugi klik ne šalje. `ApiError` 422 → njegova `message` ispod polja; ostale greške → „Upis trenutno nije uspio. Pokušaj ponovo.".
  - `WriteResultMessage` (`bg-success-soft text-success`, ikonica kvačice; ulaz `opacity`, `y −8 → 0`, 250 ms): „{Upisan|Upisana|Upisano} {n} {dan|dana|dana} proizvodnje" + „Kalibracija se računa {nextRunLabel}." + link „Pogledaj grafikon" (`show.url(roofId)`).
  - `Production({ roof })`: `<Head title="Unos proizvodnje" />`; `fetchRoof` za naslov i `calibration.next_run_at`; eyebrow „Moj krov · Unos" (dio „Moj krov" je link na `show.url(id)`), H1 „Unos stvarne proizvodnje", podnaslov „{label} · dnevna proizvodnja sa invertera ili brojila"; `lg:grid-cols-[400px_1fr] gap-6` — lijevo `SingleDayForm` (`initialDay = initialEntryDay(window.location.search, new Date())`), desno mjesto za CSV (Task 9); poslije uspjeha `WriteResultMessage` iznad kartica i `roofState.reload()`.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): single day production entry`

---

### Task 9: CSV uvoz sa pregledom prije upisa

**Files:**
- Create: `resources/js/features/monitoring/csv-preview.ts`
- Create: `resources/js/features/monitoring/components/csv-import-card.tsx`
- Modify: `resources/js/pages/monitoring/production.tsx`
- Test: `resources/js/features/monitoring/csv-preview.test.ts`, `resources/js/features/monitoring/csv-import-card.test.tsx`

**Interfaces:**
- Consumes: `postProduction` (Task 6); `fullDateLabel`, `formatDecimal`, `plural` (Task 2); `WriteResultMessage` (Task 8).
- Produces:
  - `visiblePreviewRows(rows: ProductionPreviewRow[], limit?: number): { visible: ProductionPreviewRow[]; hiddenCount: number }` — `limit` 5; svi `error` i `replace` + prvi `new` do `limit`, redom po `line`
  - `previewSummaryText(summary: ProductionPreviewResponse['summary']): string` — dijelovi sa brojem 0 se izostavljaju
  - `writeButtonLabel(toWrite: number): string`
  - `rowStatusText(row: ProductionPreviewRow): string`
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
    expect(previewSummaryText(previewFixture.summary)).toBe('11 novih · 1 izmjena · 1 greška');
    expect(previewSummaryText({ new: 1, replace: 0, error: 2, to_write: 1 })).toBe('1 novi · 2 greške');
    expect(writeButtonLabel(12)).toBe('Upiši 12 dana');
    expect(writeButtonLabel(1)).toBe('Upiši 1 dan');
});
it('describes each row', () => {
    const [newRow, , replaceRow, , , , errorRow] = previewFixture.rows;
    expect(rowStatusText(newRow)).toBe('novo');
    expect(rowStatusText(replaceRow)).toBe('zamjenjuje raniji unos (3,2 kWh)');
    expect(rowStatusText(errorRow)).toBe('greška: prazna vrijednost, red se preskače');
});
```

`csv-import-card.test.tsx` (`File` iz jsdom: `new File(['date,kWh\n2026-11-21,9.1\n'], 'proizvodnja-novembar.csv', { type: 'text/csv' })`):

```ts
it('previews before writing and writes on confirm', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(previewFixture).mockResolvedValueOnce({ ...previewFixture, dry_run: false, written: 12 });
    const onWritten = vi.fn();
    render(<CsvImportCard roofId={8} onWritten={onWritten} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), { target: { files: [csvFile] } });
    await screen.findByText('proizvodnja-novembar.csv');
    expect(vi.mocked(apiPost)).toHaveBeenCalledWith('/api/roofs/8/production', { csv: 'date,kWh\n2026-11-21,9.1\n', dry_run: true });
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
    expect(vi.mocked(apiPost)).toHaveBeenLastCalledWith('/api/roofs/8/production', { csv: 'date,kWh\n2026-11-21,9.1\n', dry_run: false });
});
it('cannot write when nothing is writable', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce({ ...previewFixture, summary: { new: 0, replace: 0, error: 1, to_write: 0 } });
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), { target: { files: [csvFile] } });
    expect(((await screen.findByRole('button', { name: 'Upiši 0 dana' })) as HTMLButtonElement).disabled).toBe(true);
});
it('refuses a file over 1 MB without sending it', async () => {
    const big = new File(['x'.repeat(1_048_577)], 'veliki.csv', { type: 'text/csv' });
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), { target: { files: [big] } });
    await screen.findByText('Fajl je veći od 1 MB. Podijeli ga na manje dijelove.');
    expect(vi.mocked(apiPost)).not.toHaveBeenCalled();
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
  - Tekstovi stanja: `new` „novo" (ikonica plus, `text-success`); `replace` „zamjenjuje raniji unos ({formatDecimal(previous_kwh, 1, 2)} kWh)" (`text-warning`); greške „greška: {opis}, red se preskače" sa opisima `empty_value` „prazna vrijednost", `bad_date` „neispravan datum", `bad_number` „neispravan broj", `negative` „negativna vrijednost", `future_day` „dan u budućnosti", `duplicate_in_file` „dan se ponavlja u fajlu"; red greške `bg-destructive-soft`, tekst `text-destructive`. Oblici: novi `novi/nova/novih`, izmjena `izmjena/izmjene/izmjena`, greška `greška/greške/grešaka`, red `red/reda/redova`, dan `dan/dana/dana`.
  - Kartica: „CSV fajl", „Više dana odjednom. Format: date,kWh", oznaka „Pregled prije upisa" (mono, `bg-muted`). Bez fajla: isprekidano polje „Izaberi CSV fajl ili ga prevuci ovdje" + dugme „Izaberi fajl" (skriveni `<input type="file" accept=".csv,text/csv" aria-label="CSV fajl">`, prevlačenje radi isto). Sa fajlom: ime fajla, „{rows.length} {plural red} · date,kWh", dugme „Zamijeni". Tabela „Datum" / „kWh" / „Stanje" (`fullDateLabel(day)` ili `raw`; `formatDecimal(kwh, 1, 2)` ili „—"), `visiblePreviewRows` + dugme „… još N redova" koje otvara sve. Dno: `previewSummaryText` (bold), „Odustani" (tekst dugme), primarno `writeButtonLabel(to_write)` (`disabled` kad je 0 ili dok zahtjev traje).
  - Tok: izbor fajla → provjera veličine (> 1.048.576 bajtova → poruka, bez slanja) → `await file.text()` → `postProduction(roofId, { csv, dry_run: true })` → pregled; „Upiši …" → isti `csv` sa `dry_run: false` → `onWritten(response)` i povratak na prazno stanje. `ApiError` 422 → njegova `message`; ostalo → „Pregled trenutno nije uspio. Pokušaj ponovo.".
  - Pokret: redovi pregleda ulaze `opacity` sa razmakom 20 ms (prvih 10), poruke `opacity` + `y −8 → 0` 250 ms.
  - `production.tsx`: desna kolona `CsvImportCard` sa istim `onWritten` kao `SingleDayForm`.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(monitoring-ui): CSV import with preview`

---

### Task 10: Vizuelna provjera, završna provjera i javljanje

**Files:** – (izmjene samo ako provjera nađe grešku u fajlovima toka)

- [ ] **Step 1: Vizuelna provjera (uslovno).** Ako `main` već ima tok `auth-roofs` (`git log main --oneline | grep -i "auth-roofs"`): `git merge main`, u `.env` worktree-ja `VITE_USE_FIXTURES=true` i `MAIL_MAILER=log`, `npm run dev`; na `https://voltis-monitoring-ui.test/prijava` traži link za `VOLTIS_DEMO_EMAIL`, otvori ga iz `storage/logs/laravel.log`. Uporedi sa slikama na 1440 i 390 px: `/moj-krov/8` ↔ `moj-krov-1440.png`, `moj-krov-390.png`; `/moj-krov/8/unos` ↔ `unos-proizvodnje-*`; `/moj-krov` (krovovi demo korisnika) ↔ lista iz Task 7; prazno stanje kroz test (Task 7) ili korisnika bez krova. Provjeri i reduced motion (DevTools → Rendering → `prefers-reduced-motion: reduce`). Razlike u razmacima, bojama ili tekstu ispravi u fajlovima toka. Vrati `.env` (`VITE_USE_FIXTURES` ukloni). Ako `auth-roofs` nije u `main`-u: preskoči i navedi to u poruci iz Step 4.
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

- [ ] **Step 4: Javi orkestratoru** — `hc send t151 "tok monitoring-ui: gotovo, stream/monitoring-ui, stranice /moj-krov, /moj-krov/{roof}, /moj-krov/{roof}/unos nad primjerima; vizuelna provjera: <urađena | čeka auth-roofs>"`.
