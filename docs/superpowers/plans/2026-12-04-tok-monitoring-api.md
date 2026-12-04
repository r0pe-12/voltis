# Tok `monitoring-api` — prognoza, dnevni pregled, unos proizvodnje i kalibracija — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementirati `RatioCalibrator` i tri endpointa ekrana „Moj krov" — `GET /api/roofs/{roof}/forecast`, `GET /api/roofs/{roof}/daily`, `POST /api/roofs/{roof}/production` — nad `hourly_series` (puni tok `series`), `actual_production` i `calibrations`.

**Architecture:** `app/Services/Monitoring/` čita serije u lokalnim danima (`LocalDay`, `SeriesReader`; dan sata je lokalni dan njegove sredine, `ts − 30 min`, u `Europe/Podgorica`). `RatioCalibrator` računa `k = ΣE_a / ΣE_s` nad upotrebljivim danima iz posljednjih 30 kalendarskih dana i upisuje `calibrations`. `ForecastReport` i `DailyReport` sklapaju odgovore (nepotpun dan → `null`, nikad djelimičan zbir kao cio dan), a `ProductionCsv` + `ProductionImport` pretvaraju ručni unos ili CSV u pregled sa statusom svakog reda i upisuju samo kad je `dry_run = false`. Kontroleri su tanki: krov uvijek preko vlasnika.

**Tech Stack:** PHP 8.4, Laravel 13 (Form Request, query builder `upsert`, `travelTo`), PostgreSQL 18 (`timestamptz`, `at time zone`), Pest 5.

**Spec:** `docs/SPEC.md` §5.1, §6.5, §9, §10, §11, §12.1 (ekrani 4 i 5), §14, §15 (NFR-1, NFR-3, NFR-4, NFR-6), §16; `docs/superpowers/specs/2026-12-04-voltis-design.md` §4, §6.1, §6.3, §10, §11. Ugovori: `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 3–9. Zavisnost: `docs/superpowers/plans/2026-12-04-tok-series.md` (Tumačenja: `ts` je kraj sata; prošli `kwh_expected` se ne prepisuje). Podaci: `docs/design/data/real-data.json` (`monitoring`). Ekrani: `docs/design/export/moj-krov-1440.png`, `moj-krov-varijanta-primjer-1440.png`, `unos-proizvodnje-1440.png`.

## Zahtjev za izmjenu ugovora — prihvaćeno

Orkestrator je prihvatio obje tačke: Faza A Task 9 Step 2 pravi primjere, `production.request.json` i `ProductionRequest` tačno ovako, a tijelo `RecalibrateRoofs::handle` je upisano u Fazu A Task 8. Koraci označeni sa **[ZIU-n]** se oslanjaju na tačku n. Puni blok `calibration` živi samo u `daily.json`; `roof.json` (tok `auth-roofs`) nosi samo `calibration: {k, computed_at}`.

### 1. Oblik `forecast.json`, `daily.json`, `production-preview.json` i TS tipova [ZIU-1]

*Zašto:* Faza A Task 9 Step 2 pravi ova tri primjera „iz `real-data.json`", ali oblik ne propisuje, a `monitoring-ui` i ovaj tok rade paralelno nad njima. Bez zaključanog oblika svaki od njih izmisli svoj. *Prihvaćeno:* Faza A piše primjere i tipove tačno ovako (vrijednosti iz `real-data.json` → `monitoring`; CSV primjer sa ekrana `unos-proizvodnje-1440.png`).

Pravila oblika: dani su lokalni `Y-m-d`; svaki trenutak je ISO-8601 u UTC (`toIso8601ZuluString()`, npr. `2026-12-04T10:00:00Z`), kao u `roof.json` toka `auth-roofs`; sat je opisan svojim **početkom** (UI ga prikazuje u `Europe/Podgorica`). U `real-data.json` je `ts_local` **kraj** sata (`2026-12-04 12:00` = sat 11–12 h), pa `best_hours` `12:00, 13:00, 14:00` znači prozor **11:00–14:00**.

Vrijednosti primjera su stvarni ishod za showcase krov 4.12.2026. u 09:45:49Z (B5): nema stvarne proizvodnje ni kalibracije → `null`. Svaka vrijednost u `sources` je pun `SourceInfo` — tačno `Sources::info(<ključ>)` Faze A (`…` u primjerima ispod Faza A zamjenjuje stvarnim tekstom; `url`/`date` su `null` gdje ih `Sources` nema). `best_hours` je objekat stalnog oblika `{start, end, kwh}` ili `null` (po danu), **ne** rječnik sa dinamičkim ključevima.

Pravilo helpera (odluka orkestratora 4.12.): **svaki element niza u odgovoru mora odgovarati obliku bar jednog elementa niza u primjeru**, a `null` u odgovoru prolazi samo gdje je u tom elementu `null`. Zato svaki niz čiji elementi mogu imati `null` polja ima i element sa tim poljima `null` (`null` u primjeru prima bilo šta):
- `forecast.json` `days`: treći element je dan bez podataka (krov prije prvog preuzimanja, rupa u prognozi: `total_kwh.value`, `best_hours` i `hours[].kwh` su `null`). `ForecastReport` uvijek vraća samo danas i sjutra; treći element postoji samo zbog ovog pravila, a UI čita `days[0]` i `days[1]`.
- `daily.json` `days`: primjer je odgovor na `?from=2026-11-19&to=2026-12-05` (17 dana), jer 2026-11-19 nema serija (`real-data.json` počinje 2026-11-20) pa je taj dan sav `null` — stvarni ishod, a pokriva i dane prije praćenja krova i rupe u oba sloja. Podrazumijevani raspon (14 dana) je podskup.
- `production-preview.json` `rows`: vidi otvoreno pitanje ispod primjera.

`forecast.json`:

```json
{
  "refreshed_at": { "forecast": "2026-12-04T09:45:49Z", "satellite": "2026-12-04T09:45:49Z" },
  "calibration_k": { "value": null, "src": "voltis" },
  "days": [
    {
      "day": "2026-12-04",
      "total_kwh": { "value": 9.95, "unit": "kWh", "src": "open-meteo-forecast" },
      "best_hours": { "start": "2026-12-04T10:00:00Z", "end": "2026-12-04T13:00:00Z", "kwh": 5.321 },
      "hours": [{ "start": "2026-12-03T23:00:00Z", "kwh": 0 }]
    },
    {
      "day": "2026-12-05",
      "total_kwh": { "value": 10.72, "unit": "kWh", "src": "open-meteo-forecast" },
      "best_hours": { "start": "2026-12-05T10:00:00Z", "end": "2026-12-05T13:00:00Z", "kwh": 5.592 },
      "hours": [{ "start": "2026-12-04T23:00:00Z", "kwh": 0 }]
    },
    {
      "day": "2026-12-06",
      "total_kwh": { "value": null, "unit": "kWh", "src": "open-meteo-forecast" },
      "best_hours": null,
      "hours": [{ "start": "2026-12-05T23:00:00Z", "kwh": null }]
    }
  ],
  "sources": { "open-meteo-forecast": { "label": "…", "url": "…", "date": "…", "needs_source": false }, "voltis": { "label": "…", "url": null, "date": null, "needs_source": false } }
}
```

`hours` ima po 24 stavke: za 2026-12-04 stavke `hourly_today_tomorrow` sa `ts_local` od `2026-12-04 01:00` do `2026-12-05 00:00` (`start = ts_local − 1 h`, u UTC), za 2026-12-05 od `2026-12-05 01:00` do `2026-12-05 23:00` plus sat sa `start` `2026-12-05T22:00:00Z` (23–24 h lokalno) i `kwh 0` (noć; `real-data.json` ga nema). Treći dan (`2026-12-06`) ima tačno jednu stavku `hours`, kao gore.

`daily.json` (17 dana, 2026-11-19 … 2026-12-05: 2026-11-19 sav `null`, ostali iz `monitoring.daily`; `days[15]` je današnji dan u toku):

```json
{
  "from": "2026-11-19",
  "to": "2026-12-05",
  "refreshed_at": { "forecast": "2026-12-04T09:45:49Z", "satellite": "2026-12-04T09:45:49Z" },
  "layers": {
    "expected": { "unit": "kWh", "src": "open-meteo-forecast" },
    "measured": { "unit": "kWh", "src": "open-meteo-satellite" },
    "actual": { "unit": "kWh", "src": "user" }
  },
  "days": [
    { "day": "2026-11-19", "expected_kwh": null, "measured_kwh": null, "actual_kwh": null, "in_progress": false, "measured_until": null },
    { "day": "2026-11-20", "expected_kwh": 6.3, "measured_kwh": 11.52, "actual_kwh": null, "in_progress": false, "measured_until": null },
    { "day": "2026-11-22", "expected_kwh": 2.56, "measured_kwh": 3.94, "actual_kwh": null, "in_progress": false, "measured_until": null },
    { "day": "2026-12-04", "expected_kwh": 9.95, "measured_kwh": 1.69, "actual_kwh": null, "in_progress": true, "measured_until": "2026-12-04T09:00:00Z" },
    { "day": "2026-12-05", "expected_kwh": 10.72, "measured_kwh": null, "actual_kwh": null, "in_progress": false, "measured_until": null }
  ],
  "calibration": {
    "k": { "value": null, "src": "voltis" },
    "deviation_before_pct": { "value": null, "unit": "%", "src": "voltis" },
    "deviation_after_pct": { "value": null, "unit": "%", "src": "voltis" },
    "window_days": null,
    "usable_days": 0,
    "min_days": { "value": 14, "unit": "days", "src": "param:calibration_min_days" },
    "max_days": { "value": 30, "unit": "days", "src": "param:calibration_max_days" },
    "k_min": { "value": 0.6, "src": "param:calibration_k_min" },
    "k_max": { "value": 1.1, "src": "param:calibration_k_max" },
    "computed_at": null
  },
  "sources": {
    "open-meteo-forecast": { "label": "…", "url": "…", "date": "…", "needs_source": false },
    "open-meteo-satellite": { "label": "…", "url": "…", "date": "…", "needs_source": false },
    "user": { "label": "…", "url": null, "date": null, "needs_source": false },
    "voltis": { "label": "…", "url": null, "date": null, "needs_source": false },
    "param:calibration_min_days": { "label": "…", "url": "…", "date": "…", "needs_source": false },
    "param:calibration_max_days": { "label": "…", "url": "…", "date": "…", "needs_source": false },
    "param:calibration_k_min": { "label": "…", "url": "…", "date": "…", "needs_source": false },
    "param:calibration_k_max": { "label": "…", "url": "…", "date": "…", "needs_source": false }
  }
}
```

`sources` u `daily.json` ima tačno ovih 8 ključeva (isti kao odgovor, Task 5), svaki sa punim `SourceInfo` iz `Sources::info()`.

`production-preview.json` (13 redova; vrijednosti su primjer sa ekrana, kao tamo označeno):

```json
{
  "dry_run": true,
  "source": "csv",
  "rows": [
    { "line": 2, "input": "2026-11-21,9.1", "day": "2026-11-21", "kwh": 9.1, "status": "new", "previous_kwh": null, "error": null },
    { "line": 4, "input": "2026-11-23,3.0", "day": "2026-11-23", "kwh": 3.0, "status": "replace", "previous_kwh": 3.2, "error": null },
    { "line": 8, "input": "2026-11-27,", "day": "2026-11-27", "kwh": null, "status": "error", "previous_kwh": null, "error": "empty_value" }
  ],
  "summary": { "new": 11, "replace": 1, "unchanged": 0, "error": 1 },
  "written": 0
}
```

Zatvoreno (odluka orkestratora N10, 5.12.): primjer ostaje 13 redova sa ekrana. Redovi sa `line`/`input` `null` (ručni unos jednog dana) i `day` `null` (`invalid_date`) nemaju odgovarajući element u primjeru, pa ugovorni test šalje CSV i `expectMatchesContract(…, 'production-preview.json')` se zove samo za CSV odgovore; TS tip `ProductionPreviewResponse` dozvoljava `null` za `line`, `input` i `day` (ZIU-1 iznad), pa UI obrađuje i odgovor za jedan dan.

Puni CSV primjera je tekst iz Task 6 (13 redova podataka i zaglavlje `date,kWh`, redovi spojeni sa `\n`). Faza A ga čuva kao `resources/js/fixtures/production.request.json` = `{"csv": "<taj tekst>"}` (bez `dry_run`, dakle pregled); i ugovorni test i `PreviewFixtures::designCsv()` (Task 6) čitaju ga odatle.

TS tipovi u `resources/js/types/contracts.ts`:

```ts
type MonitoringRefresh = { forecast: string | null; satellite: string | null };
type ForecastResponse = {
  refreshed_at: MonitoringRefresh;
  calibration_k: Sourced<number | null>;
  days: { day: string; total_kwh: Sourced<number | null>; best_hours: { start: string; end: string; kwh: number } | null; hours: { start: string; kwh: number | null }[] }[];
  sources: Record<string, SourceInfo>;
};
type DailyResponse = {
  from: string; to: string; refreshed_at: MonitoringRefresh;
  layers: Record<'expected' | 'measured' | 'actual', { unit: string; src: string }>;
  days: { day: string; expected_kwh: number | null; measured_kwh: number | null; actual_kwh: number | null; in_progress: boolean; measured_until: string | null }[];
  calibration: {
    k: Sourced<number | null>; deviation_before_pct: Sourced<number | null>; deviation_after_pct: Sourced<number | null>;
    window_days: number | null; usable_days: number; min_days: Sourced<number>; max_days: Sourced<number>; k_min: Sourced<number>; k_max: Sourced<number>; computed_at: string | null;
  };
  sources: Record<string, SourceInfo>;
};
type ProductionError = 'invalid_format' | 'invalid_date' | 'empty_value' | 'invalid_number' | 'negative_value' | 'future_day' | 'exceeds_capacity' | 'duplicate_day';
type ProductionRequest = { day: string; kwh: number; dry_run?: boolean } | { csv: string; dry_run?: boolean };
type ProductionPreviewResponse = {
  dry_run: boolean; source: 'manual' | 'csv';
  rows: { line: number | null; input: string | null; day: string | null; kwh: number | null; status: 'new' | 'replace' | 'unchanged' | 'error'; previous_kwh: number | null; error: ProductionError | null }[];
  summary: { new: number; replace: number; unchanged: number; error: number };
  written: number;
};
```

### 2. Tijelo posla `RecalibrateRoofs` [ZIU-2]

*Zašto:* ugovor je `Calibrator::calibrate(Roof $roof)` (jedan krov), a Faza A Task 8 kaže samo da tijelo posla „poziva servis" — nije rečeno koje krovove. *Prihvaćeno (Faza A Task 8):* `handle(Calibrator $calibrator): void` = `Roof::query()->lazyById()->each(fn (Roof $roof) => $calibrator->calibrate($roof));` (svi krovovi; kalibrator sam briše zastario faktor).

## Odluke orkestratora koje plan prati

- `tests/Feature/Foundation/ContainerTest.php`: provjera `NotImplemented` je dataset sa po jednim redom po interfejsu i komentarom `// tok: <ime>`; ovaj tok u Task 8 briše svoj red (`Calibrator`) — jedina dozvoljena izmjena tog fajla (README pravilo 6), uz skidanje `->skip('tok: monitoring-api')` sa ugovornih testova.
- Iz plana `series`: `hourly_series.ts` je **kraj** sata u UTC; `kwh_expected` prošlog sata je posljednja prognoza data prije tog sata; sat bez kWh (pv-engine pao) ima vrijeme upisano, a `kwh_*` `null`.
- **B6 (pregled 4.12.):** pripremu stanja za ugovorne testove `api.roofs.forecast|daily|production` piše Faza A Task 9 Step 3 (`travelTo('2026-12-04T09:45:49Z')`, `ParametersSeeder`, showcase krov vlasnika, `actingAs`, satni redovi preko `Tests\Support\ShowcaseSeries::seed`, tijelo POST-a iz `production.request.json`). Ovaj tok ugovorne testove ne mijenja — samo skida `skip` (Task 8). Da bi odgovor prošao primjer, priprema mora dati: krov sa `forecast_fetched_at` i `satellite_fetched_at` (`refreshed_at` je objekat, ne niz, a u primjerima su stringovi) i POST sa CSV-om iz `production.request.json` (redovi tog CSV-a su redovi primjera). Dani prognoze i dnevnog pregleda prolaze bez obzira na potpunost, jer primjeri imaju element sa svim `null` poljima. Task 1 Step 6 to provjerava.
- **B5 + pravilo nizova:** `expectMatchesContract` — `null` u primjeru dozvoljava bilo šta; `null` u odgovoru prolazi samo gdje je u primjeru `null`; rječnici sa dinamičkim ključevima (`sources`) porede samo oblik vrijednosti (svaka vrijednost u odgovoru mora odgovarati obliku bar jedne vrijednosti rječnika u primjeru — N18); prazan niz u odgovoru prolazi; **svaki element niza u odgovoru mora odgovarati bar jednom elementu niza u primjeru**; `int`/`float` su isti tip. Primjeri ZIU-1 zato imaju element sa `null` poljima (vidi „Pravilo helpera").
- **B1:** `fixtures.test.ts` provjerava primjere sa `satisfies Widen<T>`, pa literal unije (`source`, `status`, `error`) ostaju u tipovima ZIU-1.
- **M1:** `Calibration` ima `$primaryKey = 'roof_id'`, `$incrementing = false`, `$timestamps = false` i `$fillable` (sve kolone); `HourlySeries` `CREATED_AT = null`; `ActualProduction` `UPDATED_AT = null`.
- **M24:** rute `api.roofs.forecast|daily|production` su u `routes/api/monitoring.php` (Faza A Task 9, „fajl rute"); taj fajl pripada ovom toku.
- **FR-13:** prozor kalibracije je najviše posljednjih 30 kalendarskih dana (SPEC §6.5 „najviše posljednjih 30"), ne 30 najnovijih upotrebljivih dana bez obzira na starost.
- **CSV (MINOR):** red sa praznom vrijednošću (`2026-11-27,`) daje `empty_value`, dosljedno primjeru `production-preview.json`.

## Odluke ovog plana

- **Dan sata** = lokalni datum `ts − 30 min` u `config('voltis.timezone')`. Sat 23–24 h pripada tom danu (u `real-data.json` je grupisan po `ts_local` — brojčano isto, jer je noć 0).
- **Potpun dan** = broj sati sa vrijednošću sloja jednak broju sati lokalnog dana (23/24/25). Nepotpun prošli ili budući dan → `null`. Danas: izmjereno je zbir do sada, `in_progress: true`, `measured_until` = kraj posljednjeg izmjerenog sata.
- **Kalibracija:** prozor je posljednjih `calibration_max_days` kalendarskih dana prije današnjeg: lokalni dani `d` sa `danas − calibration_max_days ≤ d < danas` (4.12. → 4.11.–3.12.). Upotrebljiv dan = u prozoru, ima `actual_production` i potpuno izmjereno. `k` se računa nad svim upotrebljivim danima prozora (dakle najviše 30); manje od `calibration_min_days` ili `ΣE_s = 0` → nema `k` i red u `calibrations` se briše (red postoji ⇔ `k` postoji). Stariji dani nikad ne ulaze, ni kad u prozoru fali dana. `k` se ograničava na `[calibration_k_min, calibration_k_max]`.
- **Odstupanje (NFR-4)** = `Σ|x_d − E_a,d| / ΣE_a,d × 100` nad istim danima, prije `x = E_s`, poslije `x = k·E_s` (naspram satelita, kao i `k`; dani sa malom proizvodnjom ne dižu procenat kao kod prosjeka procenata).
- **Prognoza** se množi sa `k` kad postoji; **dnevni pregled** pokazuje nekorigovano očekivano (poređenje modela, satelita i stvarnog).
- **Najbolji sati** = prozor od 3 uzastopna sata sa najvećim zbirom u cijelom lokalnom danu (svi sati imaju kWh; jednaki zbirovi → raniji; zbir 0 → `null`). Dužina prozora je izbor prikaza, ne tarifa ni faktor, pa je konstanta `BestHours::LENGTH = 3`.
- **Zaokruživanje:** kWh po satu 3 decimale, dnevni zbir 2, `k` 3, procenti 1. Zbir dana = `round(Σ sirovih × k, 2)`, ne zbir zaokruženih sati.
- **Unos proizvodnje:** `dry_run` je podrazumijevano `true` (klijent koji ga zaboravi nikad ne upisuje). Upisuju se samo `new` i `replace`. Dozvoljen je i današnji dan; budući nije. Gornja granica dana je `kwp × 24` kWh (fizički maksimum; hvata izvoz u Wh). Kalibracija se ne računa odmah nego noću u 03:00 (kako piše na ekranu).
- **CSV:** razdvajač `;` ako ga prvi neprazni red sadrži, inače `,`; uz `;` važi decimalni zarez. Datumi `2026-11-21`, `21.11.2026`, `21.11.2026.`, `3.12.2026.`. Prvi neprazni red bez ijedne cifre u prvoj ćeliji je zaglavlje. BOM, CRLF i prazni redovi se ignorišu; prazne ćelije **iza druge** se odbacuju (izvoz iz Excela `2026-11-21,9.1,` → 2 ćelije), a prazna druga ćelija ostaje i daje `empty_value` (`2026-11-27,` i `2026-11-27,,` → `empty_value`, kao u primjeru; `2026-11-27` bez razdvajača → `invalid_format`); `line` je fizički broj reda u fajlu (od 1). Više dana istog datuma → drugi i dalje `duplicate_day`.
- **Odgovori** su nizovi iz `*Report` klasa preko `response()->json()` (agregati, ne modeli — bez API Resource-a).

## Global Constraints

- Tok mijenja samo `app/Http/Controllers/Api/Monitoring/`, `app/Http/Requests/Monitoring/`, `app/Services/Monitoring/`, `routes/api/monitoring.php`, `tests/Feature/Monitoring/`; izuzetak je Task 8 Step 1 (README pravilo 6). Modele, `app/Support`, `app/Contracts`, poslove, `tests/Support`, `resources/js/fixtures/` samo čita; potrebna izmjena → `hc send t151`.
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` je globalno); ovaj tok ne pravi HTTP pozive. Vrijeme u testovima: `travelTo()`.
- Vrijeme: u bazi UTC; `ts` je kraj sata; u odgovorima su dani lokalni `Y-m-d`, a trenuci ISO-8601 u UTC (`toIso8601ZuluString()`); lokalni dan po `config('voltis.timezone')` (`Europe/Podgorica`), nikad po vremenskoj zoni sesije Postgres-a (uvijek `ts at time zone ?`).
- „Nema konstanti u kodu": `calibration_min_days` (14), `calibration_max_days` (30), `calibration_k_min` (0,6), `calibration_k_max` (1,1) iz `parameters`; `value = null` → `MissingParameter`.
- „Nema izmišljenih vrijednosti": vrijednost koje nema ili dan koji nije potpun → `null`, nikad 0.
- IDOR (SPEC §14): krov se uvijek traži kao `$request->user()->roofs()->findOrFail($roof)` → 404 za tuđi; ruta `{roof}` je `whereNumber`. Bez prijave → 401 (JSON).
- Odgovori nose samo kodove (`status`, `error`); tekst za korisnike (poruke validacije, nazivi polja) je na crnogorskom (ijekavica).
- PHP: vitičaste zagrade, promocija svojstava, eksplicitni tipovi, PHPDoc array shape-ovi (PHPStan nivo 7); `vendor/bin/pint --dirty --format agent` prije svakog commita. Vrijednosti pročitane iz baze (`real`) testovi porede sa `toEqualWithDelta(x, 0.001)`.

## Review Focus

1. **Granica lokalnog dana i promjena vremena** — sat 23–24 h, dani sa 23 i 25 sati (29.3. i 25.10.2026.) i sesija Postgres-a koja nije u UTC ne smiju pomjeriti kWh u susjedni dan. → testovi u Task 2.
2. **Nepotpun dan prikazan kao cio** — današnje izmjereno, rupa u satelitu, sat bez kWh jer je pv-engine pao: zbir je `null` ili označen kao dan u toku, a takav dan ne ulazi u `k`. → testovi u Task 2, 3, 4, 5.
3. **CSV iz Excela na crnogorskom** (`;`, decimalni zarez, `21.11.2026.`, BOM, CRLF) i izvoz invertera u Wh umjesto kWh. → testovi u Task 6.
4. **Stvarna proizvodnja za dane prije nego je krov praćen** (nema satelita) — prikazuje se, ali ne ulazi u `k`, i `usable_days` to pokazuje. → testovi u Task 3 i 5.
5. **Tuđi krov ili ne-numerički ID** — 404 na sva tri endpointa i ništa upisano. → testovi u Task 4, 5, 7.
6. **Stari podaci u `k`** — dan stariji od posljednjih 30 kalendarskih dana ne ulazi u `k`, ni kad u prozoru fali dana (FR-13). → testovi u Task 3.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera, bez commita)

**Interfaces:**
- Consumes (Faza A, mora postojati tačno ovako):
  - `App\Contracts\Calibrator::calibrate(Roof $roof): ?Calibration`; placeholder `App\Services\Monitoring\RatioCalibrator`, vezan u `VoltisServiceProvider`.
  - Modeli: `Roof` (`user`, `hourlySeries`, `actualProduction`, `calibration` hasOne; `kwp`, `forecast_fetched_at`, `satellite_fetched_at`), `Calibration` (`roof_id` PK, `$incrementing = false`, `$timestamps = false`, `$fillable` sa `roof_id, k, window_days, deviation_before_pct, deviation_after_pct, computed_at`), `HourlySeries` (`CREATED_AT = null`), `ActualProduction` (`UPDATED_AT = null`), `User::roofs()`, `RoofFactory::showcase()` (`kwp 3.9`).
  - `App\Support\Parameters::get(string $key): ParameterValue`; `App\Support\Sources::collect(array $srcKeys): array` sa ključevima `open-meteo-forecast`, `open-meteo-satellite`, `user`, `voltis`; `App\Exceptions\MissingParameter(string $key)`.
  - `App\Jobs\RecalibrateRoofs::handle(Calibrator $calibrator): void`.
  - Rute `api.roofs.forecast`, `api.roofs.daily`, `api.roofs.production` (middleware `auth`) u `routes/api/monitoring.php` (Faza A Task 9, „fajl rute"), kontroleri `App\Http\Controllers\Api\Monitoring\{ForecastController,DailyController,ProductionController}` (invokable, 501).
  - `expectMatchesContract(TestResponse $response, string $fixture): void` (klasa `Tests\Support\Contract`, funkcija u `tests/Pest.php`; semantika B5 iz Odluka orkestratora); primjeri `resources/js/fixtures/{forecast,daily,production-preview,production.request}.json`.
  - Ugovorni testovi `tests/Feature/Contract/` za tri rute sa pripremom Faze A (B6) i `->skip('tok: monitoring-api')`; helper `Tests\Support\ShowcaseSeries::seed(Roof $roof)`.

- [ ] **Step 1: Grana, tag i baze** — `git branch --show-current && git merge-base --is-ancestor faza-a HEAD && echo faza-a-ok && grep DB_DATABASE .env .env.testing` → `stream/monitoring-api`, `faza-a-ok`, `voltis_monitoring-api` / `voltis_monitoring-api_testing` (ime baze kako ga je orkestrator napravio).
- [ ] **Step 2: Ugovori, modeli i rute** — `cat app/Contracts/Calibrator.php app/Services/Monitoring/RatioCalibrator.php app/Jobs/RecalibrateRoofs.php app/Models/Calibration.php routes/api/monitoring.php && grep -n "CREATED_AT\|UPDATED_AT" app/Models/HourlySeries.php app/Models/ActualProduction.php && php artisan route:list --path=api/roofs` → potpisi, svojstva modela i rute kao u Interfaces. Razlika → `hc send t151 "tok monitoring-api: ugovor se razlikuje od plana: <razlika>"` i stani.
- [ ] **Step 3: Parametri kalibracije** — `grep -n "calibration_" database/seeders/ParametersSeeder.php` → četiri ključa sa vrijednostima 14, 30, 0.6, 1.1.
- [ ] **Step 4: Prihvaćene izmjene su u Fazi A** — `resources/js/fixtures/{forecast,daily,production-preview}.json` imaju ključeve iz ZIU-1 na svim nivoima, a `sources` u njima pune `SourceInfo` vrijednosti (nijedna `{}`); `forecast.json` ima 3 dana (treći sa `null` poljima), `daily.json` 17 dana od 2026-11-19 (prvi sav `null`, `days[15]` = 2026-12-04 u toku); `production.request.json` ima `csv` jednak tekstu iz Task 6 (`php -r 'echo json_decode(file_get_contents("resources/js/fixtures/production.request.json"), true)["csv"];'` → zaglavlje + 13 redova, osmi fizički red `2026-11-27,`); `types/contracts.ts` ima `ForecastResponse`, `DailyResponse`, `ProductionPreviewResponse` i `ProductionRequest`, a `RecalibrateRoofs::handle` ima tijelo iz ZIU-2. Razlika → `hc send t151 "tok monitoring-api: Faza A se razlikuje od ZIU-<n>: <razlika>"` i čekaj odgovor prije Task 3.
- [ ] **Step 5: Testovi Faze A prolaze** — `php artisan migrate:fresh --seed && php artisan test --compact` → sve PASS ili SKIPPED (skip samo `tok: …`).
- [ ] **Step 6: Zapiši stanje za Task 8 i provjeri pripremu (B6)** — `grep -rn "tok: monitoring-api" tests` → `skip`-ovi ugovornih testova u `tests/Feature/Contract/` i red `Calibrator` u dataset-u `ContainerTest.php`. Zatim pročitaj ta tri testa i `tests/Support/ShowcaseSeries.php`: priprema mora pokriti dva uslova iz Odluka orkestratora (B6) — `forecast_fetched_at` i `satellite_fetched_at` na krovu, CSV iz `production.request.json`. Fali nešto → `hc send t151 "tok monitoring-api: priprema ugovornog testa <ruta> ne daje <uslov>; odgovor tada ima null gdje primjer nema"` i nastavi sa Task 2 (odgovor se čeka do Task 8).

---

### Task 2: Lokalni dani i čitanje serija

**Files:**
- Create: `app/Services/Monitoring/LocalDay.php`, `app/Services/Monitoring/SeriesReader.php`
- Create: `tests/Feature/Monitoring/MonitoringFixtures.php`
- Test: `tests/Feature/Monitoring/SeriesReaderTest.php`

**Interfaces:**
- Consumes: `config('voltis.timezone')`; tabela `hourly_series`.
- Produces:
  - `LocalDay` (`final`, statičke metode; dan je `CarbonImmutable` na lokalnoj ponoći):
    - `today(): CarbonImmutable`; `parse(string $day): CarbonImmutable` (strogo `Y-m-d`: `format('Y-m-d') === $day`, inače `InvalidArgumentException` — `createFromFormat` sam prelije 2026-02-30 u mart);
    - `tsRange(CarbonImmutable $fromDay, CarbonImmutable $toDay): array{0: CarbonImmutable, 1: CarbonImmutable}` — UTC granice za `ts`: `from < ts ≤ to` (početak `$fromDay` i početak dana poslije `$toDay`);
    - `hoursIn(CarbonImmutable $day): int`; `of(CarbonInterface $ts): string` (lokalni `Y-m-d` od `ts − 30 min`).
  - `SeriesReader` (jedan upit po metodi, grupisanje u SQL-u preko `to_char((ts - interval '30 minutes') at time zone ?, 'YYYY-MM-DD')`, zbir kao `double precision`):
    - `dailyTotals(int $roofId, CarbonImmutable $fromDay, CarbonImmutable $toDay): array<string, array{expected: ?float, expected_hours: int, measured: ?float, measured_hours: int, measured_until: ?CarbonImmutable}>` — ključ je dan; samo dani sa redovima; `measured_until` = najveći `ts` sa `kwh_measured`.
    - `hours(int $roofId, CarbonImmutable $fromDay, CarbonImmutable $toDay): array<string, list<array{start: CarbonImmutable, kwh: ?float}>>` — po danu, po `ts`; `start = ts − 1 h` (UTC), `kwh` = `kwh_expected`.
  - `Tests\Feature\Monitoring\MonitoringFixtures` (statičke metode; koriste ih Task 3–7):
    - `realData(): array` — dekodiran `docs/design/data/real-data.json`;
    - `hour(int $roofId, string $tsUtc, array $columns): void` — upsert po `(roof_id, ts)` samo sa datim kolonama, `ts` kao `->utc()->format('Y-m-d H:i:sP')`, `updated_at = now()`;
    - `seedDay(int $roofId, string $day, ?float $expected, ?float $measured, ?int $measuredHours = null): void` — red za svaki sat lokalnog dana (`hoursIn`); sloj je `0.0` u svakom satu osim sata koji počinje u 12:00 lokalno, gdje stoji cijela vrijednost; `null` sloj → `null` u svim satima; uz `$measuredHours = N` izmjereno postoji samo u prvih N sati, a cijela vrijednost stoji u N-tom;
    - `seedRealForecast(int $roofId): void` — 48 stavki `monitoring.hourly_today_tomorrow` (`ts` = `ts_local` u `Europe/Podgorica` → UTC; `kwh_expected = kwh`, `ghi_f = ghi`, `temp_c = temp_c`) plus red `2026-12-05T23:00:00Z` sa `kwh_expected 0.0`;
    - `seedRealDaily(int $roofId): void` — `seedDay` za svaku stavku `monitoring.daily` od 2026-11-20 do 2026-12-03 (`expected_kwh`, `measured_kwh`), zatim `seedRealForecast`, pa `kwh_measured 0.0` za `ts` 2026-12-04T00:00Z … 08:00Z i `1.69` za 09:00Z;
    - `actual(int $roofId, string $day, float $kwh, string $source = 'manual'): void`;
    - `calibrationDays(int $roofId, string $firstDay, int $count, float $measured, float $actual): void` — za `$count` uzastopnih dana: `seedDay($day, $measured, $measured)` + `actual($day, $actual)`.

- [ ] **Step 1: Napiši testove koji padaju** (`$roof = Roof::factory()->showcase()->create()`)
  - `it('assigns an hour to the local day of its middle')` — `hour()` sa `kwh_expected`: `2026-12-03T23:00:00Z` 1.0, `2026-12-04T00:00:00Z` 2.0, `2026-12-04T23:00:00Z` 4.0, `2026-12-05T00:00:00Z` 8.0 → `dailyTotals($id, parse('2026-12-03'), parse('2026-12-05'))`: `2026-12-03` expected 1.0; `2026-12-04` expected 6.0, `expected_hours 2`; `2026-12-05` 8.0. Uz to `LocalDay::of(parse('2026-12-04T23:00:00Z')) === '2026-12-04'` i `of(parse('2026-12-03T23:00:00Z')) === '2026-12-03'`.
  - `it('groups by local day when the database session is not in utc')` — `DB::statement("SET TIME ZONE 'Asia/Tokyo'")`, isti podaci → isti rezultat.
  - `it('knows daylight saving days')` — `hoursIn(parse('2026-03-29')) === 23`, `2026-10-25` → 25, `2026-12-04` → 24; `tsRange(parse('2026-10-25'), parse('2026-10-25'))` = `2026-10-24T22:00:00Z`, `2026-10-25T23:00:00Z`; `seedDay($id, '2026-10-25', 5.0, 4.0)` → `expected_hours 25`, `measured_hours 25`, expected 5.0, measured 4.0.
  - `it('uses the local date for today')` — `travelTo('2026-12-04T23:30:00Z')` → `today()->format('Y-m-d') === '2026-12-05'`; `parse('2026-02-30')` baca `InvalidArgumentException`.
  - `it('sums the real forecast into two local days')` — `seedRealForecast`, `dailyTotals($id, parse('2026-12-03'), parse('2026-12-05'))` → `2026-12-04` expected 9.947 (24 sata), `2026-12-05` 10.721 (24 sata), `2026-12-03` 1 sat.
  - `it('lists the hours of a local day by their start')` — poslije `seedRealForecast`, `hours($id, parse('2026-12-04'), parse('2026-12-04'))['2026-12-04']` ima 24 stavke; `$h[0]['start']->toIso8601ZuluString() === '2026-12-03T23:00:00Z'`; `$h[10]['kwh']` 1.432, `$h[11]['kwh']` 1.75.
  - `it('reports how far the measured layer reaches')` — `seedRealDaily` → `2026-12-04`: measured 1.69, `measured_hours 10`, `measured_until` jednak `2026-12-04T09:00:00Z`; `2026-12-05`: measured `null`, `measured_hours 0`.
  - `it('reads one roof only')` — drugi krov (`Roof::factory()->create()`) sa `seedDay` istog dana ne mijenja zbir prvog.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Monitoring/SeriesReaderTest.php`
- [ ] **Step 3: Implementiraj `LocalDay`, `SeriesReader` i `MonitoringFixtures`** po Interfaces.
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add app/Services/Monitoring tests/Feature/Monitoring && git commit -m "feat(monitoring): local days and hourly series reader"`

---

### Task 3: `RatioCalibrator`

**Files:**
- Create: `app/Services/Monitoring/CalibrationSettings.php`
- Modify: `app/Services/Monitoring/RatioCalibrator.php`
- Test: `tests/Feature/Monitoring/RatioCalibratorTest.php`

**Interfaces:**
- Consumes: `LocalDay`, `SeriesReader::dailyTotals()`, `MonitoringFixtures` (Task 2); `Parameters`; `MissingParameter`; `RecalibrateRoofs`.
- Produces:
  - `CalibrationSettings` (`final readonly`): `int $minDays, int $maxDays, float $kMin, float $kMax`; `static fromParameters(Parameters $parameters): self` (ključevi `calibration_min_days`, `calibration_max_days`, `calibration_k_min`, `calibration_k_max`; `value = null` → `MissingParameter`).
  - `RatioCalibrator::__construct(Parameters $parameters, SeriesReader $series)`.
  - `RatioCalibrator::usableDays(Roof $roof): list<array{day: string, measured: float, actual: float}>` — upotrebljivi dani (Odluke ovog plana) iz prozora `[today − maxDays, today − 1]`, rastuće po danu. Jedan upit nad `actual_production` (`day >= today − maxDays` i `day < today`) + `dailyTotals` nad istim prozorom.
  - `RatioCalibrator::calibrate(Roof $roof): ?Calibration` — dovoljno dana i `ΣE_s > 0` → `$roof->calibration()->updateOrCreate([], [k, window_days, deviation_before_pct, deviation_after_pct, computed_at = now()])` i vraća model; inače briše red krova i vraća `null`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `$this->seed(ParametersSeeder::class)`, `travelTo('2026-12-04T09:45:49Z')`, showcase krov)
  - `it('computes k against the satellite')` — `calibrationDays($id, '2026-11-14', 10, 10.0, 9.0)` + `calibrationDays($id, '2026-11-24', 10, 10.0, 9.4)` → model: `k` 0.92, `window_days` 20, `deviation_before_pct` 8.7, `deviation_after_pct` 2.2, `computed_at` = 2026-12-04T09:45:49Z; isto u tabeli `calibrations`.
  - `it('does not calibrate with fewer than fourteen usable days')` — 13 dana → `null`, `calibrations` prazna.
  - `it('removes an old factor when the data no longer suffices')` — red `k 0.9` za krov + 13 dana → `null` i red obrisan.
  - `it('clamps k to the parameter bounds', function (float $actual, float $k, float $before, float $after) {…})->with([[5.0, 0.6, 100.0, 20.0], [13.0, 1.1, 23.1, 15.4]])` — 14 dana od `2026-11-20`, izmjereno 10.0.
  - `it('uses only the last thirty calendar days')` — `calibrationDays` od `2026-10-25` 10 dana (10.0 / 5.0), od `2026-11-04` 15 dana (10.0 / 9.0), od `2026-11-19` 15 dana (10.0 / 9.4) → `k` 0.92, `window_days` 30; `usableDays($roof)[0]['day'] === '2026-11-04'` (dani 25.10.–3.11. su potpuni, ali van prozora).
  - `it('starts the window thirty days before today', function (string $firstDay, int $usable, ?float $k) {…})->with([['2026-11-03', 13, null], ['2026-11-04', 14, 0.92]])` — `calibrationDays($id, $firstDay, 14, 10.0, 9.2)` → `count(usableDays($roof)) === $usable`; `calibrate($roof)?->k` je `$k` (± 0.001) — 3.11. je van prozora, pa 13 dana nije dovoljno.
  - `it('does not reach for older days when the window has too few')` — `calibrationDays($id, '2026-10-15', 14, 10.0, 9.2)` + `calibrationDays($id, '2026-11-25', 9, 10.0, 9.2)` → `usableDays` 9 dana, `calibrate` vraća `null`, `calibrations` prazna.
  - `it('ignores today, incomplete days and days without series')` — `calibrationDays($id, '2026-11-21', 12, 10.0, 9.2)`; 2026-12-03: `seedDay(…, 10.0, 10.0, measuredHours: 20)` + `actual` 9.2; 2026-11-10: samo `actual` 9.0 (u prozoru, ali bez serija — krov tada nije praćen); 2026-12-04: `seedDay(…, 10.0, 10.0)` + `actual` 9.2 → `usableDays($roof)` ima 12 dana, `calibrate` vraća `null`.
  - `it('skips a window whose satellite sum is zero')` — 14 dana izmjereno 0.0, stvarno 1.0 → `null`, bez izuzetka.
  - `it('fails loudly when a calibration parameter has no value')` — `Parameter::query()->where('key', 'calibration_k_max')->update(['value' => null])`, `Cache::forget('voltis.parameters')`, `app()->forgetInstance(Parameters::class)` → `calibrate` baca `MissingParameter`.
  - **[ZIU-2]** `it('recalibrates every roof from the nightly job')` — showcase sa `calibrationDays($id, '2026-11-20', 14, 10.0, 9.2)` + drugi krov bez podataka → `RecalibrateRoofs::dispatchSync()` → `calibrations` ima tačno jedan red, za showcase, `k` 0.92.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Monitoring/RatioCalibratorTest.php` (placeholder baca `NotImplemented`)
- [ ] **Step 3: Implementiraj `CalibrationSettings` i `RatioCalibrator`** po Interfaces i Odlukama ovog plana (formule za `k` i odstupanje, zaokruživanje).
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add app/Services/Monitoring tests/Feature/Monitoring && git commit -m "feat(monitoring): ratio calibrator against satellite"`

---

### Task 4: Prognoza po satima i najbolji sati

**Files:**
- Create: `app/Services/Monitoring/BestHours.php`, `app/Services/Monitoring/ForecastReport.php`
- Modify: `app/Http/Controllers/Api/Monitoring/ForecastController.php`, `routes/api/monitoring.php` (`->whereNumber('roof')` na sve tri rute; imena, putanje i middleware ostaju)
- Test: `tests/Feature/Monitoring/BestHoursTest.php`, `tests/Feature/Monitoring/ForecastTest.php`

**Interfaces:**
- Consumes: `LocalDay`, `SeriesReader::hours()`, `MonitoringFixtures` (Task 2); `Roof::calibration`; `Sources::collect()`.
- Produces:
  - `BestHours` (`final`): `const LENGTH = 3`; `static find(array $hours): ?array` — `list<array{start: CarbonImmutable, kwh: ?float}>` → `array{start: CarbonImmutable, end: CarbonImmutable, kwh: float}|null`; uzastopno znači `start` sljedećeg = `start` + 1 h.
  - `ForecastReport::build(Roof $roof): array` — oblik `forecast.json` (ZIU-1): dani danas i sjutra (lokalno); sat `kwh = round(kwh_expected × k, 3)` ili `null`; `total_kwh.value` = `round(Σ × k, 2)` samo za potpun dan, inače `null`; `best_hours.kwh = round(Σ prozora × k, 3)`; `k` iz `$roof->calibration?->k` (nema → 1 za množenje, `calibration_k.value null`); `refreshed_at` iz `forecast_fetched_at`/`satellite_fetched_at` kao `toIso8601ZuluString()` ili `null`; `sources = Sources::collect(['open-meteo-forecast', 'voltis'])`.
  - `ForecastController::__invoke(Request $request, int $roof, ForecastReport $report): JsonResponse`.

- [ ] **Step 1: Napiši testove koji padaju**

`BestHoursTest` (bez baze; lokalna pomoćna funkcija pravi sate od lokalne ponoći 2026-12-04 iz niza kWh; „stvarni dan" = `kwh` stavki 1–24 iz `hourly_today_tomorrow`):
  - `it('finds the best three hours of the real day')` → `start` `2026-12-04T10:00:00Z` (11:00 lokalno), `end` `2026-12-04T13:00:00Z`, `kwh` 5.321.
  - `it('prefers the earlier window on a tie')` — `[0, 1, 1, 1, 0, 1, 1, 1]` → `start` 01:00 lokalno.
  - `it('does not bridge a gap', …)->with(['missing hour', 'hour without kwh'])` — stvarni dan bez sata koji počinje u 12:00, odnosno sa `kwh null` u njemu → `start` 09:00, `end` 12:00 lokalno, `kwh` 4.155.
  - `it('has no best hours without production')` — 24 nule → `null`; dva sata → `null`.

`ForecastTest` (`beforeEach`: `travelTo('2026-12-04T09:45:49Z')`, `$this->seed(ParametersSeeder::class)`, showcase krov sa `forecast_fetched_at` i `satellite_fetched_at` = 2026-12-04T09:45:49Z, `actingAs($roof->user)`; zahtjev `getJson(route('api.roofs.forecast', ['roof' => $roof->id]))`):
  - `it('returns today and tomorrow from the real forecast')` — `seedRealForecast` → 200; `days.0.day` `2026-12-04`; `days.0.hours` 24 stavke, `days.0.hours.0.start` `2026-12-03T23:00:00Z`, `days.0.hours.11.kwh` 1.75; `days.0.total_kwh` = `{value: 9.95, unit: 'kWh', src: 'open-meteo-forecast'}`; `days.0.best_hours` = `{start: '2026-12-04T10:00:00Z', end: '2026-12-04T13:00:00Z', kwh: 5.321}`; `days.1.total_kwh.value` 10.72, `days.1.best_hours.start` `2026-12-05T10:00:00Z`, `days.1.best_hours.kwh` 5.592; `calibration_k.value` `null`; `refreshed_at.forecast` `2026-12-04T09:45:49Z`; `sources` ima ključeve `open-meteo-forecast` i `voltis`; `expectMatchesContract($response, 'forecast.json')`.
  - `it('corrects the forecast with the roof factor')` — red `calibrations` (`k 0.92`, `window_days 21`, `deviation_before_pct 9.1`, `deviation_after_pct 2.4`, `computed_at` 2026-12-04T02:00Z) → `calibration_k.value` 0.92, `days.0.hours.11.kwh` 1.61, `days.0.total_kwh.value` 9.15, `days.1.total_kwh.value` 9.86, `days.0.best_hours.kwh` 4.895.
  - `it('leaves the total empty for an incomplete day')` — `seedRealForecast` pa obriši red `ts 2026-12-05T23:00:00Z` → `days.1.hours` 23 stavke, `days.1.total_kwh.value` `null`, `days.1.best_hours.start` `2026-12-05T10:00:00Z`.
  - `it('keeps an hour without expected kwh as a gap')` — `kwh_expected = null` za `ts 2026-12-04T12:00:00Z` (sat 12–13 h lokalno) → `days.0.hours.12.kwh` `null`, `days.0.total_kwh.value` `null`, `days.0.best_hours` `{start: '2026-12-04T08:00:00Z', end: '2026-12-04T11:00:00Z', kwh: 4.155}`; `expectMatchesContract($response, 'forecast.json')` prolazi (dan sa rupom odgovara trećem elementu primjera).
  - `it('answers with empty days before the first fetch')` — bez redova, `*_fetched_at` `null` → 200; dva dana, `hours` `[]`, `total_kwh.value` `null`, `best_hours` `null`, `refreshed_at.forecast` `null`.
  - `it('hides the roof from anyone but its owner')` — `actingAs(User::factory()->create())` → 404; bez prijave → 401; `getJson('/api/roofs/abc/forecast')` kao vlasnik → 404.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Monitoring/BestHoursTest.php tests/Feature/Monitoring/ForecastTest.php`
- [ ] **Step 3: Implementiraj `BestHours`, `ForecastReport`, `ForecastController` i `whereNumber` u ruti** — kontroler: krov preko `$request->user()->roofs()->findOrFail($roof)`, zatim `response()->json($report->build($roof))`.
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add app/Services/Monitoring app/Http/Controllers/Api/Monitoring routes/api/monitoring.php tests/Feature/Monitoring && git commit -m "feat(monitoring): hourly forecast with best hours"`

---

### Task 5: Dnevni pregled i sažetak kalibracije

**Files:**
- Create: `app/Services/Monitoring/DailyReport.php`, `app/Http/Requests/Monitoring/DailyRequest.php`
- Modify: `app/Http/Controllers/Api/Monitoring/DailyController.php`
- Test: `tests/Feature/Monitoring/DailyTest.php`

**Interfaces:**
- Consumes: `LocalDay`, `SeriesReader::dailyTotals()`, `MonitoringFixtures` (Task 2); `RatioCalibrator::usableDays()`, `CalibrationSettings` (Task 3); `Sources::collect()`.
- Produces:
  - `DailyRequest`: pravila `from`, `to` = `date_format:Y-m-d`, `to` = `after_or_equal:from`; `prepareForValidation()` dopunjava `to` = sjutra (lokalno) i `from` = `to − 13 dana` (samo kad je `to` ispravan `Y-m-d`; inače `from` ostaje prazan i pravila javljaju grešku na `to`); `after()` dodaje grešku na `to` kad je raspon duži od 366 dana: „Raspon može biti najviše 366 dana."; `attributes()`: `from` → `početni datum`, `to` → `krajnji datum`; `range(): array{0: CarbonImmutable, 1: CarbonImmutable}` (preko `LocalDay::parse`).
  - `DailyReport::build(Roof $roof, CarbonImmutable $fromDay, CarbonImmutable $toDay): array` — oblik `daily.json` (ZIU-1): red za svaki dan raspona; `expected_kwh`/`measured_kwh` = zbir zaokružen na 2 samo za potpun sloj; danas: izmjereno je zbir do sada (ako ima sati), `in_progress true`, `measured_until` = posljednji izmjereni `ts` (kraj sata) kao `toIso8601ZuluString()`; `actual_kwh` iz `actual_production`; `calibration` iz reda `calibrations` (ili `null` vrijednosti), `usable_days = count(usableDays($roof))`, granice kao `Sourced` iz `CalibrationSettings` (`min_days`/`max_days` sa `unit 'days'` i `src 'param:calibration_min_days'`/`'param:calibration_max_days'`, `k_min`/`k_max` sa `src 'param:calibration_k_min'`/`'param:calibration_k_max'`); `sources = Sources::collect(['open-meteo-forecast', 'open-meteo-satellite', 'user', 'voltis', 'param:calibration_min_days', 'param:calibration_max_days', 'param:calibration_k_min', 'param:calibration_k_max'])`.
  - `DailyController::__invoke(DailyRequest $request, int $roof, DailyReport $report): JsonResponse`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach` kao u `ForecastTest`; zahtjev `getJson(route('api.roofs.daily', ['roof' => $roof->id] + $query))`)
  - `it('returns fourteen local days ending tomorrow by default')` — `seedRealDaily` → 200; `from` `2026-11-22`, `to` `2026-12-05`; `days` 14 stavki; `days.0` = `{day: '2026-11-22', expected_kwh: 2.56, measured_kwh: 3.94, actual_kwh: null, in_progress: false, measured_until: null}`; `days.11` expected 10.84, measured 11.8; `days.12` = `{day: '2026-12-04', expected_kwh: 9.95, measured_kwh: 1.69, in_progress: true, measured_until: '2026-12-04T09:00:00Z'}`; `days.13` expected 10.72, measured `null`; `layers.expected.src` `open-meteo-forecast`, `layers.measured.src` `open-meteo-satellite`, `layers.actual.src` `user`; `expectMatchesContract($response, 'daily.json')`.
  - `it('shows actual production next to the model')` — `seedRealDaily` + `actual($id, '2026-12-02', 11.1)` → `days.10.actual_kwh` 11.1.
  - `it('leaves a past day with missing satellite hours empty')` — `seedRealDaily`, pa `kwh_measured = null` za `ts` 2026-11-25T00:00Z … 03:00Z → dan `2026-11-25`: `measured_kwh` `null`, `expected_kwh` 2.71; `expectMatchesContract($response, 'daily.json')` prolazi.
  - `it('honours an explicit range')` — `from=2026-12-01&to=2026-12-02` → 2 dana.
  - `it('rejects a bad range', function (array $query, string $field) {…})->with([[['from' => '2026-12-05', 'to' => '2026-11-22'], 'to'], [['from' => '04.12.2026'], 'from'], [['from' => '2025-01-01', 'to' => '2026-12-05'], 'to']])` → 422, `assertJsonValidationErrors([$field])`.
  - `it('summarises a missing calibration')` — bez podataka → `calibration` = `{k: {value: null, src: 'voltis'}, window_days: null, usable_days: 0, computed_at: null}`; `min_days.value` 14, `max_days.value` 30, `k_min.value` 0.6, `k_max.value` 1.1, `k_max.src` `param:calibration_k_max`; `sources` ima ključ `param:calibration_min_days`.
  - `it('summarises a stored calibration')` — red `calibrations` kao u `ForecastTest` + `calibrationDays($id, '2026-11-29', 3, 10.0, 9.2)` → `calibration.k.value` 0.92, `deviation_before_pct.value` 9.1, `deviation_after_pct.value` 2.4, `window_days` 21, `usable_days` 3, `computed_at` `2026-12-04T02:00:00Z`.
  - `it('counts entries before tracking as shown but not usable')` — `actual($id, '2026-11-10', 9.0)` bez serija → `?from=2026-11-10&to=2026-11-10`: `days.0.actual_kwh` 9.0, `expected_kwh` `null`; `calibration.usable_days` 0; `expectMatchesContract($response, 'daily.json')` prolazi (dan bez serija odgovara 2026-11-19 iz primjera).
  - `it('hides the roof from anyone but its owner')` — tuđi krov → 404; bez prijave → 401.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Monitoring/DailyTest.php`
- [ ] **Step 3: Implementiraj `DailyRequest`, `DailyReport` i `DailyController`** (krov preko vlasnika, kao u Task 4).
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add app/Services/Monitoring app/Http tests/Feature/Monitoring && git commit -m "feat(monitoring): daily expected, measured and actual with calibration summary"`

---

### Task 6: CSV i pregled unosa proizvodnje

**Files:**
- Create: `app/Services/Monitoring/ProductionCsv.php`, `app/Services/Monitoring/ProductionImport.php`, `app/Services/Monitoring/ImportRow.php`, `app/Services/Monitoring/ProductionPreview.php`
- Create: `tests/Feature/Monitoring/PreviewFixtures.php`
- Test: `tests/Feature/Monitoring/ProductionImportTest.php`

**Interfaces:**
- Consumes: `LocalDay` (Task 2); `Roof::kwp`; tabela `actual_production`.
- Produces:
  - `ImportRow` (`final readonly`): `?int $line, ?string $input, ?string $day, ?float $kwh, string $status, ?float $previousKwh, ?string $error`; `toArray(): array` (ključevi `line, input, day, kwh, status, previous_kwh, error`). `status` ∈ `new|replace|unchanged|error`; `error` ∈ kodovi iz ZIU-1 (`ProductionError`).
  - `ProductionCsv::lines(string $csv): list<array{line: int, input: string, day: ?string, kwh: ?float, error: ?string}>` — samo raščlanjivanje (Odluke ovog plana, CSV): redovi preko `preg_split('/\R/')`, ćelije `str_getcsv($line, $delimiter, '"', '')` (PHP 8.4 traži izričit `escape`), zatim se odbacuju prazne ćelije iza druge (prazna druga ćelija ostaje); greške `invalid_format` (≠ 2 ćelije), `invalid_date`, `empty_value` (druga ćelija prazna poslije `trim`), `invalid_number` (dozvoljeno `^-?\d+(\.\d+)?$` poslije zamjene decimalnog zareza), prva greška pobjeđuje; `day` je popunjen kad god je datum ispravan.
  - `ProductionPreview` (`final readonly`): `string $source` (`csv`|`manual`), `list<ImportRow> $rows`; `summary(): array{new: int, replace: int, unchanged: int, error: int}`; `toArray(bool $dryRun, int $written): array` — oblik `production-preview.json`.
  - `ProductionImport`:
    - `fromCsv(Roof $roof, string $csv): ProductionPreview` — redovi iz `ProductionCsv::lines`, zatim provjere domena;
    - `fromDay(Roof $roof, string $day, float $kwh): ProductionPreview` — jedan red, `line` i `input` `null`, iste provjere domena;
    - provjere domena redom (samo za redove bez greške): `negative_value` (`kwh < 0`), `future_day` (`day > LocalDay::today()`), `exceeds_capacity` (`round(kwh, 3) > round(kwp × 24, 3)`), `duplicate_day` (drugo i dalje pojavljivanje dana); zatim status iz jednog upita postojećih dana: nema → `new`, `round(previous, 3) == round(kwh, 3)` → `unchanged`, inače `replace` sa `previousKwh`;
    - `write(Roof $roof, ProductionPreview $preview): int` — u transakciji `upsert` redova `new` i `replace` po `['roof_id', 'day']` (`kwh`, `source` = `$preview->source`, `created_at = now()`); vraća broj upisanih.
  - `Tests\Feature\Monitoring\PreviewFixtures::designCsv(): string` — `csv` iz `resources/js/fixtures/production.request.json` (isti tekst koji šalje ugovorni test Faze A; jedan izvor, bez kopije u PHP-u). Tekst je tačno:

```text
date,kWh
2026-11-21,9.1
2026-11-22,3.6
2026-11-23,3.0
2026-11-24,11.2
2026-11-25,2.6
2026-11-26,1.4
2026-11-27,
2026-11-28,1.7
2026-11-29,6.1
2026-11-30,10.8
2026-12-01,11.1
2026-12-02,11.0
2026-12-03,10.9
```

- [ ] **Step 1: Napiši testove koji padaju** (`travelTo('2026-12-04T09:45:49Z')`; showcase krov, `kwp 3.9`; `actual($id, '2026-11-23', 3.2)`)
  - `it('previews the design example without writing')` — `fromCsv($roof, PreviewFixtures::designCsv())` → 13 redova, `summary()` = `['new' => 11, 'replace' => 1, 'unchanged' => 0, 'error' => 1]`; red `line 4`: `day '2026-11-23'`, `kwh 3.0`, `status 'replace'`, `previousKwh` 3.2 ± 0.001; red `line 8`: `day '2026-11-27'`, `kwh null`, `status 'error'`, `error 'empty_value'`, `input '2026-11-27,'`; u `actual_production` i dalje 1 red.
  - `it('reads a spreadsheet export in the local format')` — `"\u{FEFF}datum;kWh\r\n21.11.2026.;9,1\r\n22.11.2026;3,6\r\n3.12.2026.;10,84\r\n\r\n"` → 3 reda `new`: `line` 2, 3, 4; `day` `2026-11-21`, `2026-11-22`, `2026-12-03`; `kwh` 9.1, 3.6, 10.84.
  - `it('accepts a file without a header and a trailing empty cell')` — `"2026-11-21,9.1,\n2026-11-22,3.6"` → 2 reda `new`, `line` 1 i 2.
  - `it('flags a bad row', function (string $row, string $error) {…})->with([['2026-11-21', 'invalid_format'], ['2026-11-21,9.1,7', 'invalid_format'], ['2026-11-21,9,1', 'invalid_format'], ['2026-11-21,', 'empty_value'], ['2026-11-21,,', 'empty_value'], ['2026-02-30,1', 'invalid_date'], ['21/11/2026,1', 'invalid_date'], ['2026-11-21,abc', 'invalid_number'], ['2026-11-21,-1', 'negative_value'], ['2026-12-05,1', 'future_day'], ['2026-11-21,9100', 'exceeds_capacity']])` — CSV `"date,kWh\n{$row}"` → jedini red ima `status 'error'` i dati `error`.
  - `it('accepts the edge values')` — `"date,kWh\n2026-12-04,0\n2026-11-21,93.6"` → oba `new` (danas i tačno `3,9 × 24`).
  - `it('rejects a day repeated in the same file')` — dva reda `2026-11-21` → prvi `new`, drugi `error` / `duplicate_day`.
  - `it('marks an unchanged day')` — `"date,kWh\n2026-11-23,3.2"` → `unchanged`.
  - `it('writes new and replaced days only')` — `write($roof, fromCsv($roof, PreviewFixtures::designCsv()))` → 12; `actual_production` ima 12 redova; `2026-11-23` ima `kwh` 3.0 i `source 'csv'`; nema reda `2026-11-27`.
  - `it('builds a single manual day')` — `fromDay($roof, '2026-12-03', 10.5)` → jedan red `new`, `line null`, `input null`, `source 'manual'`; `write` → red `2026-12-03` sa `source 'manual'`.
  - `it('checks a manual day like a csv row', …)->with([['2026-12-05', 1.0, 'future_day'], ['2026-12-03', -1.0, 'negative_value'], ['2026-12-03', 94.0, 'exceeds_capacity']])`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Monitoring/ProductionImportTest.php`
- [ ] **Step 3: Implementiraj `ImportRow`, `ProductionCsv`, `ProductionPreview`, `ProductionImport`** po Interfaces.
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add app/Services/Monitoring tests/Feature/Monitoring && git commit -m "feat(monitoring): production csv parsing and import preview"`

---

### Task 7: Endpoint unosa proizvodnje

**Files:**
- Create: `app/Http/Requests/Monitoring/ProductionRequest.php`
- Modify: `app/Http/Controllers/Api/Monitoring/ProductionController.php`
- Test: `tests/Feature/Monitoring/ProductionEndpointTest.php`

**Interfaces:**
- Consumes: `ProductionImport`, `ProductionPreview`, `PreviewFixtures::designCsv()` (Task 6); `MonitoringFixtures` (Task 2).
- Produces:
  - `ProductionRequest`: `prepareForValidation()` postavlja `dry_run = true` kad ga nema; pravila: `dry_run` `boolean`; `csv` `required_without:day`, `prohibits:day,kwh`, `string`, `max:65536`; `day` `required_without:csv`, `date_format:Y-m-d`; `kwh` `required_with:day`, `numeric`; `attributes()`: `day` → `datum`, `kwh` → `proizvodnja`, `csv` → `CSV fajl`, `dry_run` → `pregled`; `isDryRun(): bool`.
  - `ProductionController::__invoke(ProductionRequest $request, int $roof, ProductionImport $import): JsonResponse` — krov preko vlasnika; `csv` → `fromCsv`, inače `fromDay`; `written = isDryRun() ? 0 : write(...)`; 200 sa `$preview->toArray($dryRun, $written)`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `travelTo('2026-12-04T09:45:49Z')`, `$this->seed(ParametersSeeder::class)`, showcase krov, `actual($id, '2026-11-23', 3.2)`, `actingAs` vlasnika; `postJson(route('api.roofs.production', ['roof' => $roof->id]), $body)`)
  - `it('previews a csv without writing by default')` — `['csv' => PreviewFixtures::designCsv()]` → 200; `dry_run true`, `source 'csv'`, `summary` `{new: 11, replace: 1, unchanged: 0, error: 1}`, `written 0`, `rows.6.error` `empty_value`; `actual_production` ima 1 red; `expectMatchesContract($response, 'production-preview.json')`.
  - `it('writes a csv when asked')` — `['csv' => PreviewFixtures::designCsv(), 'dry_run' => false]` → `written 12`, `actual_production` 12 redova.
  - `it('writes one manual day that the daily view then shows')` — `['day' => '2026-12-03', 'kwh' => 10.5, 'dry_run' => false]` → `written 1`, `source 'manual'`; `getJson(route('api.roofs.daily', ['roof' => $roof->id, 'from' => '2026-12-03', 'to' => '2026-12-03']))` → `days.0.actual_kwh` 10.5.
  - `it('rejects a malformed request', function (array $body, string $field) {…})->with([[[], 'day'], [['csv' => 'x', 'day' => '2026-12-03', 'kwh' => 1], 'csv'], [['day' => '03.12.2026', 'kwh' => 1], 'day'], [['day' => '2026-12-03'], 'kwh'], [['day' => '2026-12-03', 'kwh' => 'deset'], 'kwh'], [['csv' => str_repeat('a', 65537)], 'csv'], [['csv' => 'x', 'dry_run' => 'možda'], 'dry_run']])` → 422 sa greškom na polju; ništa upisano.
  - `it('answers validation in Montenegrin')` — `[]` → `errors.day.0` sadrži `datum`.
  - `it('does not touch another users roof')` — `actingAs(User::factory()->create())` + `['day' => '2026-12-03', 'kwh' => 1, 'dry_run' => false]` → 404 i `actual_production` ima 1 red; bez prijave → 401.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Monitoring/ProductionEndpointTest.php`
- [ ] **Step 3: Implementiraj `ProductionRequest` i `ProductionController`** po Interfaces.
- [ ] **Step 4: Pokreni — PASS**; zatim `php artisan test --compact tests/Feature/Monitoring` → sve PASS.
- [ ] **Step 5: Commit** — `git add app/Http tests/Feature/Monitoring && git commit -m "feat(monitoring): production entry endpoint with preview"`

---

### Task 8: Integracija i završna provjera

**Files:**
- Modify: `tests/Feature/Foundation/ContainerTest.php` (samo red `// tok: monitoring-api`), ugovorni testovi iz Task 1 Step 6 (samo `->skip('tok: monitoring-api')`)

- [ ] **Step 1: Ugovorni testovi toka (README pravilo 6)** — skini `->skip('tok: monitoring-api')` sa testova iz Task 1 Step 6 i obriši red `Calibrator` (`// tok: monitoring-api`) iz dataset-a `NotImplemented` u `ContainerTest.php`; ništa drugo. `php artisan test --compact tests/Feature/Contract tests/Feature/Foundation/ContainerTest.php` → PASS. Pripremu tih testova piše Faza A (B6); tok je ne mijenja. Ako test pada:
  - zbog oblika odgovora (ključ, tip) → greška ovog toka: ispravi kod u `app/…/Monitoring/` i ponovi;
  - zbog pripreme (npr. `refreshed_at.forecast` `null` jer krov nema `*_fetched_at` — uslovi iz Odluka orkestratora, B6) → `hc send t151 "tok monitoring-api: ugovorni test <ime> pada zbog pripreme: <šta fali>"` i čekaj odgovor; test ne diraj.
- [ ] **Step 2: Stvarne serije (ako je `series` spojen)** — `git log main --merges --oneline | grep series` → ako postoji, `git merge main`, pa:

```bash
php artisan migrate:fresh --seed
php artisan tinker --execute 'dump(app(App\Contracts\SeriesFetcher::class)->run());'
php artisan tinker --execute 'dump(app(App\Services\Monitoring\ForecastReport::class)->build(App\Models\Roof::where("is_showcase", true)->firstOrFail()));'
```

Expected: dva dana; uz pv-engine `days.0.hours` ima 24 sata sa kWh i `total_kwh.value` nije `null`; bez pv-engine-a sati imaju `kwh null` i zbir je `null` (nikad 0). U poruci navedi koje od ta dva.
- [ ] **Step 3: Cijeli paket** — `php artisan test --compact` → sve PASS ili SKIPPED (skip samo sa razlogom drugog toka).
- [ ] **Step 4: Stil i statika** — `vendor/bin/pint --dirty --format agent`, `vendor/bin/phpstan analyse` → bez grešaka.
- [ ] **Step 5: Vlasništvo** — `git diff --name-only main...HEAD` → samo putanje pod `app/Http/Controllers/Api/Monitoring/`, `app/Http/Requests/Monitoring/`, `app/Services/Monitoring/`, `routes/api/monitoring.php`, `tests/Feature/Monitoring/`, plus `tests/Feature/Foundation/ContainerTest.php` (jedan obrisan red) i ugovorni testovi (samo obrisan `->skip`). Ako su Step 1–4 nešto promijenili: `git commit -am "chore(monitoring): contract tests and final checks"`.
- [ ] **Step 6: Javi** — `hc send t151 "tok monitoring-api: gotovo, stream/monitoring-api, RatioCalibrator (prozor 30 kalendarskih dana) + /forecast, /daily, /production; dan sata = lokalni dan ts−30 min, nepotpun dan = null; stvarne serije <provjerene sa pv-engine|bez pv-engine|series nije spojen>; ugovorni testovi Faze A: ok"`.
