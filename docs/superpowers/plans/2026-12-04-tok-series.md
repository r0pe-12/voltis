# Tok `series` — prognoza, satelit i pv-engine po satu — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementirati `HttpOpenMeteoClient`, `HttpPvEngineClient` i `CellSeriesFetcher`, tako da posao `FetchHourlySeries` (Faza A) svakog sata upiše očekivano (prognoza) i izmjereno (satelit) po satu u `hourly_series` za svaki sačuvani krov.

**Architecture:** `CellSeriesFetcher::run()` učita krovove (`TrackedRoofRepository`), grupiše ih po ćeliji 0,025°, jednim pozivom povuče prognozu za sve ćelije, pa satelit po ćeliji, i za svaki sloj jednom pozove pv-engine `/simulate`. `HourlySeriesWriter` upisuje svaki sloj samo u njegove kolone (prognoza: `ghi_f, dni_f, dhi_f, temp_c, wind_ms, kwh_expected`; satelit: `ghi_s, dni_s, dhi_s, kwh_measured`) i pomjera `*_fetched_at` samo kad je sloj upisan sa kWh. Prošli sat prognoze koji već ima `kwh_expected` se ne prepisuje („očekivano" je prognoza data unaprijed, SPEC §6.5), a satelit se uvijek prepisuje. Greška izvora pogađa samo svoj sloj i svoje ćelije.

**Tech Stack:** PHP 8.4, Laravel 13 (`Http` klijent sa `retry`, query builder `upsert`), PostgreSQL 18 (`timestamptz`), Pest 5 (`Http::fake`, `Sleep::fake`, `travelTo`).

**Spec:** `docs/superpowers/specs/2026-12-04-voltis-design.md` (§4, §6.4, §9, §10) i `docs/SPEC.md` (§5, §5.1, §5.2, §6.4, §6.5, §11, NFR-1, NFR-3, NFR-7). Ugovori: `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 5, 7, 8, 11. Podaci: `docs/design/data/real-data.json`, snimci `tests/Fixtures/sources/om_forecast.json` i `om_satellite.json`.

## Odluke orkestratora koje plan prati

Zahtjevi za izmjenu ugovora iz prve verzije ovog plana su riješeni u Fazi A; ovaj plan nema otvorenih zahtjeva. Odluka orkestratora po pregledu od 4.12.2026 (`review/2026-12-04-odluke.md`, red `series`) je upisana: krov bez horizonta se preskače.

- `tests/Feature/Foundation/ContainerTest.php`: provjera `NotImplemented` je dataset sa po jednim redom po interfejsu i komentarom `// tok: <ime>`; ovaj tok u posljednjem zadatku briše svoja tri reda (`OpenMeteoClient`, `PvEngineClient`, `SeriesFetcher`) — jedina dozvoljena izmjena fajla Faze A (README pravilo 6).
- `roofs.horizon_json` je tačno `list<float>` od 36 vrijednosti (kombinovani horizont); Faza A seed ga puni za showcase i demo krovove, `auth-roofs` ga upisuje iz `assessments.horizon.combined`. Kolona je i dalje nullable. Krov sa `null` (horizont nije izračunat) se **preskače**, uz `Log::warning('series.roof_skipped', ['roof_id' => …, 'reason' => 'horizon_missing'])`. Ravan horizont (36 nula) bi bio izmišljena vrijednost (SPEC §0.3). Svaki drugi oblik je neispravan krov i preskače se isto, sa svojim razlogom.
- Faza A `RoofFactory::showcase()` postavlja `horizon_json` = `horizon.terrain_36_from_north_cw` iz `real-data.json` (Faza A Task 4); obični `Roof::factory()` ne garantuje horizont. Testovi toka ipak prave krovove samo preko `SeriesFixtures::showcaseRoof()` i `SeriesFixtures::roof()` (Task 4), koji ga izričito postavljaju na isti horizont terena, pa ne zavise od podrazumijevanih vrijednosti factory klase. Krov bez horizonta bi bio preskočen.
- PVGIS TMY: `ts = time(UTC) + irradiance_time_offset h + 30 min` (pravi `pvgis-assess`), pa `ts` u `ValidateRequest::$tmy` nije na punom satu — `PvEngineWire` ga šalje sa minutama i sekundama, bez zaokruživanja.

Tumačenja ugovora (bez izmjene; ovaj tok ih koristi, ostali tokovi treba da ih znaju):
- `PvEngineClient::simulate()` vraća `array<string, list<array{ts: CarbonImmutable, kwh: float}>>` — ključ je `roof_id` kao string, `ts` u UTC.
- `SimulateRequest::$series` je već u žičnom obliku pv-engine-a (`PvEngineWire::weatherHours()`); `ValidateRequest::$tmy` je `list<WeatherHour>` (kao iz `PvgisClient::tmy()`), klijent ga sam pretvara.
- `FetchReport::$failedCells` je `array<string, list<'forecast'|'satellite'>>`; `hoursWritten` je broj redova poslatih u upsert, oba sloja zajedno; `roofs` i `cells` broje samo praćene krovove (preskočeni se ne broje).
- Krov bez `horizon_json` (ili neispravan krov) nema satnih serija: nema redova u `hourly_series`, a `forecast_fetched_at`/`satellite_fetched_at` ostaju `null`. Važno za `monitoring-api`, `monitoring-ui` i `landing`.
- `hourly_series.kwh_expected` za sat koji je prošao je posljednja prognoza data **prije** tog sata i više se ne prepisuje — važno za `monitoring-api` i `landing`.

## Global Constraints

- Tok mijenja samo: `app/Services/Sources/OpenMeteo/`, `app/Services/Sources/PvEngine/`, `app/Services/Series/`, `tests/Feature/Series/`, plus brisanje svojih redova `// tok: series` u `tests/Feature/Foundation/ContainerTest.php` (Task 7). Ugovore, modele, `app/Support`, posao `FetchHourlySeries`, `tests/Fixtures/`, `config/voltis.php`, `composer.json` samo čita; potrebna izmjena → `hc send t151`.
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` je globalno u `tests/Pest.php`); svaki `Http::fake` navodi tačan endpoint. Pauze između pokušaja: `Sleep::fake()`. Vrijeme: `travelTo()`.
- Open-Meteo Forecast: `https://api.open-meteo.com/v1/forecast`, `hourly=shortwave_radiation,direct_normal_irradiance,diffuse_radiation,temperature_2m,wind_speed_10m`, `past_days=1`, `forecast_days=2`, `timezone=GMT`, `wind_speed_unit=ms`; **jedan poziv za sve ćelije** (koordinate odvojene zarezom).
- Open-Meteo Satellite: `https://satellite-api.open-meteo.com/v1/archive`, `models=satellite_radiation_seamless`, `hourly=shortwave_radiation,direct_normal_irradiance,diffuse_radiation`, `timezone=GMT`; posljednja 24 h, po ćeliji. Koordinate ćelije su `GridCell::center()`.
- Konvencije (dizajn spec §4): vrijeme UTC svuda; `ts` je **kraj** sata (Open-Meteo zračenje je prosjek prethodnog sata) i takav ide u bazu i u pv-engine; vjetar u m/s; aspect u PVGIS konvenciji (0 = jug); horizont 36 vrijednosti od sjevera u smjeru kazaljke.
- „Nema konstanti u kodu": `albedo`, `faiman_u0`, `faiman_u1`, `gamma_pdc`, `system_loss` dolaze iz `parameters`; parametar bez vrijednosti → `MissingParameter`.
- „Nema izmišljenih vrijednosti": sat sa `null` iz izvora se preskače (ne postaje 0); krov bez horizonta se preskače (ne dobija ravan horizont); kad izvor ili pv-engine padne, stari redovi ostaju, a `forecast_fetched_at`/`satellite_fetched_at` se ne pomjeraju (dizajn spec §10).
- Svaki klijent: 2 ponovna pokušaja sa pauzom od 500 ms (ukupno 3), samo za grešku konekcije i 5xx; zatim `SourceUnavailable`. Ključevi izvora: `open-meteo-forecast`, `open-meteo-satellite`, `pv-engine`.
- pv-engine samo preko HTTP-a (`config('voltis.pv_engine_url')`), dva poziva `/simulate` po pokretanju: prognoza, satelit (dizajn spec §6.4).
- Open-Meteo < 10.000 poziva dnevno (NFR-7): broj poziva raste sa brojem ćelija, ne krovova.
- Kod, logovi i poruke izuzetaka na engleskom; PHPStan nivo 7 prolazi (array shape u PHPDoc-u). Vrijednosti pročitane iz baze (`real`) testovi porede sa `toEqualWithDelta(x, 0.001)`.

## Review Focus

1. **Open-Meteo sa više koordinata** vraća niz objekata redom kao u zahtjevu, a sa jednom koordinatom vraća objekat (ne niz); vraćene `latitude`/`longitude` su tačke modela (42,44441 za traženih 42,4375), pa se ćelije uparuju po redosljedu, nikad po koordinatama. → testovi u Task 2.
2. **Satelit za sate koje još nije obradio vraća `null`** (u snimku 14 posljednjih sati 4.12.) — ti sati se preskaču, ne upisuju se kao 0 kWh. → test u Task 2.
3. **Sesija Postgres-a nije u UTC** (lokalni Postgres često ima `Europe/Podgorica`): `ts` upisan bez pomaka pomjeri se za sat i dnevni zbir ode u pogrešan dan. → test u Task 5.
4. **Djelimičan pad** (prognoza radi, satelit ili pv-engine ne): drugi sloj ostaje netaknut, kolone sloja koji je pao se ne brišu, `*_fetched_at` se ne pomjera. → testovi u Task 5 i Task 6.
5. **Jedan neispravan krov** (`kwp` 0, horizont sa 35 vrijednosti) natjerao bi pv-engine da vrati 422 za sve krovove. Takav krov se preskače i bilježi, a ostali se računaju. Krov bez horizonta (`horizon_json` `null`) se takođe preskače, umjesto da dobije ravan horizont (SPEC §0.3). → testovi u Task 4 i Task 6.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera, bez commita)

- [ ] **Step 1: Faza A je u grani** — `git merge-base --is-ancestor faza-a HEAD && echo ok` → `ok`; `git branch --show-current` → `stream/series`.
- [ ] **Step 2: Baze toka** — `grep DB_DATABASE .env .env.testing` → `voltis_series` i `voltis_series_testing`.
- [ ] **Step 3: Ugovori koje tok koristi postoje**

```bash
ls app/Contracts/{OpenMeteoClient,PvEngineClient,SeriesFetcher}.php \
   app/Contracts/Data/{WeatherHour,RadiationHour,SimulateRequest,ValidateRequest,ValidateResult,FetchReport}.php \
   app/Services/Sources/OpenMeteo/HttpOpenMeteoClient.php app/Services/Sources/PvEngine/HttpPvEngineClient.php \
   app/Services/Series/CellSeriesFetcher.php app/Support/{GridCell,Parameters}.php \
   app/Exceptions/{SourceUnavailable,MissingParameter}.php app/Jobs/FetchHourlySeries.php \
   tests/Fixtures/sources/{om_forecast,om_satellite}.json pv-engine/tests/fixtures/simulate_request.json
```

Expected: svi postoje. Potpisi interfejsa i DTO-ova moraju biti kao u Interfaces blokovima ovog plana (prepisani iz Faze A Task 7); ako se razlikuju → `hc send t151 "tok series: ugovor <fajl> se razlikuje od plana: <šta>"` i čekaj.
- [ ] **Step 4: Testovi Faze A prolaze** — `php artisan migrate:fresh --seed && php artisan test --compact` → sve PASS ili SKIPPED.
- [ ] **Step 5: Zapiši stanje za Task 7** — `grep -rn "tok: series" tests` → `skip`-ovi ugovornih testova (ako ih ima) i tri reda `// tok: series` u dataset-u `tests/Feature/Foundation/ContainerTest.php`.

---

### Task 2: Open-Meteo klijent (prognoza i satelit)

**Files:**
- Modify: `app/Services/Sources/OpenMeteo/HttpOpenMeteoClient.php`
- Create: `tests/Feature/Series/SeriesFixtures.php`
- Test: `tests/Feature/Series/HttpOpenMeteoClientTest.php`

**Interfaces:**
- Consumes: `App\Contracts\OpenMeteoClient`; `WeatherHour(CarbonImmutable $ts, float $ghi, float $dni, float $dhi, float $tempC, float $windMs)`; `RadiationHour(CarbonImmutable $ts, float $ghi, float $dni, float $dhi)`; `GridCell::center(string $cell): array{lat: float, lng: float}`; `SourceUnavailable(string $source, string $reason)`.
- Produces:
  - `HttpOpenMeteoClient::forecast(array $cells): array` — `list<string>` → `array<string, list<WeatherHour>>`; svaka tražena ćelija je ključ, i kad nema sati.
  - `HttpOpenMeteoClient::satellite(string $cell, CarbonImmutable $from, CarbonImmutable $to): array` — `list<RadiationHour>` sa `$from < ts ≤ $to`.
  - `Tests\Feature\Series\SeriesFixtures` (statičke metode; koriste ih Task 3–6):
    - `forecast(): array` — dekodiran `tests/Fixtures/sources/om_forecast.json` (objekat, 384 sata, 2026-11-20T00:00 – 2026-12-05T23:00);
    - `forecastForLocations(int $count): array` — `list` od `$count` kopija `forecast()`; kopija `i` (od 0) ima svaku `temperature_2m` uvećanu za `10 * i` i `latitude` = 42.44441 + i;
    - `satellite(): array` — dekodiran `tests/Fixtures/sources/om_satellite.json`;
    - `pvEngineEcho(): Closure` — callback za `Http::fake`: iz JSON tijela zahtjeva, za svaki `roofs[*]` vraća `{"roof_id": <id>, "hours": [{"ts": <ts>, "kwh": round(<ghi> / 1000, 4)}]}` za sve sate `series[<cell>]`, umotano u `{"results": [...]}`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `Sleep::fake()`)

```php
it('maps a multi-location forecast to cells by request order', function () {
    Http::fake(['api.open-meteo.com/v1/forecast*' => Http::response(SeriesFixtures::forecastForLocations(2))]);

    $hours = app(HttpOpenMeteoClient::class)->forecast(['42.4375_19.2875', '42.4625_19.2625']);

    $at = fn (string $cell) => collect($hours[$cell])
        ->first(fn (WeatherHour $h) => $h->ts->equalTo(CarbonImmutable::parse('2026-12-04T10:00:00Z')));
    expect($hours['42.4375_19.2875'])->toHaveCount(384)
        ->and([$at('42.4375_19.2875')->ghi, $at('42.4375_19.2875')->dni, $at('42.4375_19.2875')->dhi])->toBe([357.0, 635.9, 103.0])
        ->and($at('42.4375_19.2875')->tempC)->toBe(7.3)
        ->and($at('42.4375_19.2875')->windMs)->toBe(0.98)
        ->and($at('42.4375_19.2875')->ts->timezoneName)->toBe('UTC')
        ->and($at('42.4625_19.2625')->tempC)->toEqualWithDelta(17.3, 1e-9);
    Http::assertSentCount(1);
    Http::assertSent(fn (Request $r) => $r['latitude'] === '42.4375,42.4625'
        && $r['longitude'] === '19.2875,19.2625'
        && $r['past_days'] == 1 && $r['forecast_days'] == 2
        && $r['timezone'] === 'GMT' && $r['wind_speed_unit'] === 'ms'
        && $r['hourly'] === 'shortwave_radiation,direct_normal_irradiance,diffuse_radiation,temperature_2m,wind_speed_10m');
});
```

Ostali testovi u istom fajlu:
- `it('accepts a single-location forecast object')` — fake vraća `SeriesFixtures::forecast()` (objekat); `forecast(['42.4375_19.2875'])['42.4375_19.2875']` ima 384 sata.
- `it('does not call open-meteo for an empty cell list')` — `forecast([]) === []`; `Http::assertNothingSent()`.
- `it('skips forecast hours with a missing value')` — kopija fixture-a sa `hourly.temperature_2m[0] = null` → 383 sata, nema `ts` 2026-11-20T00:00Z.
- `it('throws SourceUnavailable for a malformed forecast', ...)->with([...])` — dataset: odgovor 400 `{"error": true, "reason": "Latitude must be in range of -90 to 90°"}`; tijelo bez `hourly`; `hourly.time` i `hourly.shortwave_radiation` različite dužine; `utc_offset_seconds` 3600; niz sa 1 lokacijom za 2 tražene ćelije. Očekuje se `SourceUnavailable` čija poruka sadrži `open-meteo-forecast`.
- `it('retries a failing forecast twice before giving up')` — `Http::sequence()` sa tri odgovora 503 → `SourceUnavailable`; `Http::assertSentCount(3)`; `Sleep::assertSleptTimes(2)`.
- `it('does not retry a 400 forecast response')` — jedan 400 → `SourceUnavailable`; `Http::assertSentCount(1)`.
- `it('returns satellite hours inside the window and skips unprocessed hours')` — fake `satellite-api.open-meteo.com/v1/archive*` → `SeriesFixtures::satellite()`; `satellite('42.4375_19.2875', CarbonImmutable::parse('2026-12-03T23:00:00Z'), CarbonImmutable::parse('2026-12-04T23:00:00Z'))` ima tačno 10 sati, prvi `ts` 2026-12-04T00:00Z, posljednji 2026-12-04T09:00Z (10:00–23:00 su `null` u snimku); zahtjev ima `latitude=42.4375`, `longitude=19.2875`, `models=satellite_radiation_seamless`, `start_date=2026-12-03`, `end_date=2026-12-04`, `timezone=GMT`, `hourly=shortwave_radiation,direct_normal_irradiance,diffuse_radiation`.
- `it('reads satellite values for the exact hour')` — prozor `2026-12-03T10:00Z`–`2026-12-04T10:00Z` daje 23 sata; sat `2026-12-03T11:00Z` ima `ghi 431.2`, `dni 799.1`, `dhi 89.5`.
- `it('throws SourceUnavailable when the satellite api fails')` — tri odgovora 500 → poruka sadrži `open-meteo-satellite`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Series/HttpOpenMeteoClientTest.php` (prazna implementacija baca `NotImplemented`).

- [ ] **Step 3: Implementiraj `HttpOpenMeteoClient`** — konstante `FORECAST_URL`, `SATELLITE_URL`; `Http::timeout(20)->connectTimeout(5)->retry(3, 500, when: ConnectionException ili RequestException sa 5xx, throw: false)`; `ConnectionException` i ne-2xx → `SourceUnavailable`. Koordinate sa 4 decimale, spojene zarezom. Odgovor sa ključem `hourly` na vrhu je jedna lokacija → umotaj u niz; broj lokacija ≠ broj ćelija → `SourceUnavailable`. Jedan privatni parser kolona: `utc_offset_seconds` ≠ 0, nedostaje tražena promjenljiva ili različite dužine → `SourceUnavailable`; `ts = CarbonImmutable::createFromFormat('Y-m-d\TH:i', $time, 'UTC')`; sat sa ijednim `null` se preskače. Satelit: `start_date`/`end_date` su UTC datumi od `$from` i `$to`, zatim filter `$from < ts ≤ $to`.

- [ ] **Step 4: Pokreni — PASS** (ista komanda).

- [ ] **Step 5: Commit**

```bash
git add app/Services/Sources/OpenMeteo tests/Feature/Series
git commit -m "feat(series): Open-Meteo forecast and satellite client"
```

---

### Task 3: pv-engine klijent i žični oblik

**Files:**
- Create: `app/Services/Sources/PvEngine/PvEngineWire.php`
- Modify: `app/Services/Sources/PvEngine/HttpPvEngineClient.php`
- Test: `tests/Feature/Series/HttpPvEngineClientTest.php`

**Interfaces:**
- Consumes: `App\Contracts\PvEngineClient`; `SimulateRequest(array $roofs, array $series, array $model)`; `ValidateRequest(array $roof, array $tmy, float $pvgisKwhYear, array $model)`; `ValidateResult(float $engineKwhYear, float $pvgisKwhYear, float $diffPct)`; `WeatherHour`; `Parameters::get(string $key): ParameterValue`; `MissingParameter(string $key)`; `SeriesFixtures` (Task 2).
- Produces:
  - `PvEngineWire::timestamp(CarbonInterface $ts): string` — UTC, format `Y-m-d\TH:i:s\Z` (npr. `2026-12-04T10:00:00Z`); isti string je ključ sata u `app/Services/Series/`.
  - `PvEngineWire::weatherHours(array $hours): array` — `list<WeatherHour>` → `list<array{ts: string, ghi: float, dni: float, dhi: float, temp: float, wind: float}>`.
  - `PvEngineWire::parameter(Parameters $parameters, string $key): float` — `MissingParameter` kad je `value` `null`.
  - `PvEngineWire::model(Parameters $parameters): array{albedo: float, faiman_u0: float, faiman_u1: float}`.
  - `HttpPvEngineClient::simulate(SimulateRequest $r): array<string, list<array{ts: CarbonImmutable, kwh: float}>>` — `POST {pv_engine_url}/simulate`, tijelo `{model, roofs, series}`.
  - `HttpPvEngineClient::validate(ValidateRequest $r): ValidateResult` — `POST {pv_engine_url}/validate`, tijelo `{model, roof, tmy: PvEngineWire::weatherHours($r->tmy), pvgis_kwh_year}`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `Sleep::fake()`, `config(['voltis.pv_engine_url' => 'http://pv-engine.test'])`, `$this->seed(ParametersSeeder::class)`)
  - `it('sends a simulate body with the pv-engine schema keys')` — zahtjev: krov = `roofs[0]` iz `pv-engine/tests/fixtures/simulate_request.json`, serija = `PvEngineWire::weatherHours()` nad prva 2 sata `SeriesFixtures::forecast()` (parsirana u `WeatherHour`), model = `PvEngineWire::model(app(Parameters::class))`; fake `pv-engine.test/simulate` → `SeriesFixtures::pvEngineEcho()`. U poslatom tijelu skupovi ključeva na nivoima: vrh, `model`, `roofs[0]`, `series[<ćelija>][0]` jednaki su onima u `simulate_request.json`; `series[<ćelija>][0]['ts'] === '2026-11-20T00:00:00Z'`.
  - `it('returns simulated kwh per roof with utc timestamps')` — fake vraća `{"results":[{"roof_id":"7","hours":[{"ts":"2026-12-04T10:00:00Z","kwh":1.234}]}]}` → rezultat ima ključ `'7'` sa jednim satom: `ts` jednak `2026-12-04T10:00Z` u zoni `UTC`, `kwh` `1.234`.
  - `it('reads the model parameters from the parameters table')` — `PvEngineWire::model(...)` je `['albedo' => 0.2, 'faiman_u0' => 25.0, 'faiman_u1' => 6.84]`; `PvEngineWire::parameter($p, 'gamma_pdc') === -0.0029` (seed P1); poslije `DB::table('parameters')->where('key', 'usable_factor')->update(['value' => null])` (prije prvog čitanja `Parameters`; seed P1 ima 0,70, pa test sam briše vrijednost) `PvEngineWire::parameter($p, 'usable_factor')` baca `MissingParameter`.
  - `it('throws SourceUnavailable when pv-engine is down', ...)->with([...])` — dataset: tri odgovora 503 (`Http::assertSentCount(3)`); `Http::failedConnection()`; tijelo 200 bez `results`. Poruka sadrži `pv-engine`.
  - `it('does not retry a 422 from pv-engine')` — 422 → `SourceUnavailable`; `Http::assertSentCount(1)`.
  - `it('validates a roof against the pvgis yearly total')` — fake `pv-engine.test/validate` → `{"engine_kwh_year": 1395, "pvgis_kwh_year": 1402, "diff_pct": -0.5}`; rezultat `ValidateResult(1395.0, 1402.0, -0.5)`; poslato tijelo ima `pvgis_kwh_year` 1402 i `tmy[0]` sa ključevima `ts, ghi, dni, dhi, temp, wind`; TMY sat sa `ts` 2005-01-01T10:40:30Z (PVGIS pomak, nije pun sat) poslat je kao `'2005-01-01T10:40:30Z'`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Series/HttpPvEngineClientTest.php`

- [ ] **Step 3: Implementiraj** — `PvEngineWire` (`final`, statičke metode iz Interfaces). `HttpPvEngineClient`: `Http::baseUrl(config('voltis.pv_engine_url'))->acceptJson()->timeout(60)` (`validate`: 120), isti `retry` kao u Task 2; ne-2xx, `ConnectionException`, nedostaje `results` ili `hours` → `SourceUnavailable('pv-engine', …)` sa statusom i najviše 200 znakova tijela u poruci.

- [ ] **Step 4: Pokreni — PASS** (ista komanda).

- [ ] **Step 5: Commit** — `git add app/Services/Sources/PvEngine tests/Feature/Series && git commit -m "feat(series): pv-engine client and wire format"`

---

### Task 4: Krovovi koje posao prati

**Files:**
- Create: `app/Services/Series/TrackedRoof.php`, `app/Services/Series/TrackedRoofRepository.php`
- Modify: `tests/Feature/Series/SeriesFixtures.php`
- Test: `tests/Feature/Series/TrackedRoofRepositoryTest.php`

**Interfaces:**
- Consumes: `App\Models\Roof` (`grid_cell`, `tilt_deg`, `aspect_deg`, `kwp`, `horizon_json` sa cast-om `array`, `geom` u 4326); `RoofFactory::showcase()` (postavlja `horizon_json` na horizont terena iz `real-data.json`; parcijalni unique indeks dozvoljava samo jedan showcase krov).
- Produces:
  - `SeriesFixtures` dobija (koriste ih Task 4–6; nijedan test toka ne pravi krov mimo njih):
    - `terrain36(): array` — `list<float>` `horizon.terrain_36_from_north_cw` iz `docs/design/data/real-data.json` (prvi 3.8, deveti 5.3);
    - `showcaseRoof(array $attributes = []): Roof` — `Roof::factory()->showcase()->create(['horizon_json' => self::terrain36(), ...$attributes])`;
    - `roof(array $attributes = []): Roof` — `Roof::factory()->create(['tilt_deg' => 30, 'aspect_deg' => 0, 'kwp' => 3.0, 'grid_cell' => '42.4375_19.2875', 'horizon_json' => self::terrain36(), ...$attributes])` (običan, ne-showcase krov).
  - `TrackedRoof` (`final readonly class`): `int $id, string $cell, float $lat, float $lng, float $tiltDeg, float $aspectDeg, float $kwp, array $horizon` (`list<float>`, 36); `toEngineRoof(float $gammaPdc, float $loss): array{id: string, cell: string, lat: float, lon: float, tilt: float, aspect: float, kwp: float, gamma_pdc: float, loss: float, horizon: list<float>}`.
  - `TrackedRoofRepository::tracked(): Collection<int, TrackedRoof>` — svi ispravni krovovi, po `id`; `lat`/`lng` su centroid `geom` (`ST_Y`/`ST_X` od `ST_Centroid`) u jednom upitu.

- [ ] **Step 1: Napiši testove koji padaju**
  - `it('tracks the showcase roof at its centroid and cell')` — `SeriesFixtures::showcaseRoof()` → jedan `TrackedRoof`: `cell '42.4375_19.2875'`, `lat` 42.43226 ± 0.00005, `lng` 19.27724 ± 0.00005, `aspectDeg 55.0`, `tiltDeg 30.0`, `kwp 3.9`.
  - `it('sends the stored horizon')` — `SeriesFixtures::showcaseRoof()` → `horizon` je `SeriesFixtures::terrain36()` (prvi 3.8, deveti 5.3).
  - `it('skips a roof without a stored horizon')` — `Log::spy()`; `SeriesFixtures::showcaseRoof()` i `$bez = SeriesFixtures::roof(['horizon_json' => null])` → `tracked()` vraća samo showcase krov; `Log::shouldHaveReceived('warning')->with('series.roof_skipped', ['roof_id' => $bez->id, 'reason' => 'horizon_missing'])->once()`.
  - `it('skips a roof that pv-engine would reject', ...)->with([...])` — dataset atributa za `SeriesFixtures::roof($attributes)`: `kwp 0`; `tilt_deg 95`; `aspect_deg 200`; `horizon_json` sa 35 vrijednosti; `horizon_json` sa jednim elementom `"x"`; `horizon_json` kao objekat `['combined' => <36 vrijednosti>]` (nije ugovoreni oblik). Uz njega postoji `SeriesFixtures::showcaseRoof()` → `tracked()` vraća samo showcase krov.
  - `it('shapes a roof for pv-engine')` — `toEngineRoof(-0.0035, 0.14)` ima tačno ključeve `id, cell, lat, lon, tilt, aspect, kwp, gamma_pdc, loss, horizon`; `id` je string.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Series/TrackedRoofRepositoryTest.php`

- [ ] **Step 3: Implementiraj** — granice ispravnosti su granice `RoofIn` iz pv-engine šeme (Faza A Task 11): `kwp > 0`, `0 ≤ tilt ≤ 90`, `−180 ≤ aspect ≤ 180`, horizont tačno 36 brojeva. `horizon_json` `null` → krov se preskače sa razlogom `horizon_missing`; nema zamjenskog (ravnog) horizonta. Svaki preskočen krov → `Log::warning('series.roof_skipped', ['roof_id' => …, 'reason' => …])`.

- [ ] **Step 4: Pokreni — PASS** (ista komanda).

- [ ] **Step 5: Commit** — `git add app/Services/Series tests/Feature/Series && git commit -m "feat(series): tracked roofs for the hourly fetch"`

---

### Task 5: Upis u `hourly_series`

**Files:**
- Create: `app/Services/Series/HourlySeriesWriter.php`
- Test: `tests/Feature/Series/HourlySeriesWriterTest.php`

**Interfaces:**
- Consumes: `TrackedRoof` (Task 4), `WeatherHour`, `RadiationHour`, `PvEngineWire::timestamp()` (Task 3).
- Produces (`HourlySeriesWriter`; sve preko `DB::table('hourly_series')`; `ts` se upisuje sa eksplicitnim pomakom `->utc()->format('Y-m-d H:i:sP')`; upsert po `['roof_id', 'ts']` u komadima od 1.000 redova; `updated_at = $now`):
  - `writeForecast(Collection $roofs, array $hoursByCell, ?array $kwhByRoof, CarbonImmutable $now): int` — `$roofs`: `Collection<int, TrackedRoof>`; `$hoursByCell`: `array<string, list<WeatherHour>>`; `$kwhByRoof`: `array<int, array<string, float>>` (roofId ⇒ ključ sata ⇒ kWh) ili `null` kad pv-engine nije odgovorio. Kolone `ghi_f, dni_f, dhi_f, temp_c, wind_ms`, plus `kwh_expected` samo kad `$kwhByRoof` nije `null`. Red sa `ts ≤ $now` čiji postojeći `kwh_expected` nije `null` se izostavlja. Vraća broj poslatih redova.
  - `writeSatellite(Collection $roofs, array $hoursByCell, ?array $kwhByRoof, CarbonImmutable $now): int` — `$hoursByCell`: `array<string, list<RadiationHour>>`; kolone `ghi_s, dni_s, dhi_s`, plus `kwh_measured` kad `$kwhByRoof` nije `null`; uvijek prepisuje.
  - `storedWeather(array $roofIdsByCell, CarbonImmutable $from, CarbonImmutable $to): array<string, array<string, array{temp: float, wind: float}>>` — `$roofIdsByCell`: `array<string, list<int>>`; ćelija ⇒ ključ sata ⇒ `temp_c`/`wind_ms` iz bilo kog krova te ćelije, za `$from < ts ≤ $to`, samo redovi gdje nijedno nije `null`.
  - `touch(array $roofIds, string $column, CarbonImmutable $now): void` — `$column` ∈ {`forecast_fetched_at`, `satellite_fetched_at`}, inače `InvalidArgumentException`.

- [ ] **Step 1: Napiši testove koji padaju** (`travelTo(CarbonImmutable::parse('2026-12-04T10:25:00Z'))`; `SeriesFixtures::showcaseRoof()` kao `TrackedRoof` iz `TrackedRoofRepository`; sati iz `SeriesFixtures` parsirani u DTO-ove; `kwhByRoof` = `ghi / 1000` po satu)
  - `it('writes forecast weather and expected kwh per roof hour')` — `writeForecast` sa 384 sata → vraća 384; red `2026-12-04T10:00Z`: `ghi_f 357`, `dni_f 635.9`, `dhi_f 103`, `temp_c 7.3`, `wind_ms 0.98`, `kwh_expected 0.357`, `ghi_s null`.
  - `it('keeps the expected kwh of hours that already passed')` — prvi upis kao gore; drugi upis istih sati sa svim `kwh_expected` = 9.0 → vraća 37 (samo sati poslije 10:25); `2026-12-04T10:00Z` ostaje 0.357, `2026-12-04T11:00Z` postaje 9.0.
  - `it('fills a past hour whose expected kwh is still empty')` — prvi upis sa `kwhByRoof = null`, drugi sa kWh → `2026-12-04T10:00Z` ima `kwh_expected 0.357`.
  - `it('stores weather without touching expected kwh when pv-engine is down')` — upis sa kWh, pa budući sati ponovo sa `null` i svakim `ghi` + 1 → `2026-12-04T11:00Z` ima `ghi_f 390`, `kwh_expected 0.389`.
  - `it('writes satellite columns without clearing the forecast', ...)->with(['forecast first', 'satellite first'])` — `writeForecast` i `writeSatellite` (23 sata iz prozora `2026-12-03T10:00Z`–`2026-12-04T10:00Z`) u oba redosljeda → `2026-12-03T11:00Z`: `ghi_f 411`, `kwh_expected 0.411`, `ghi_s 431.2`, `kwh_measured 0.4312`.
  - `it('stores hours at the right instant when the session is not in utc')` — `DB::statement("SET TIME ZONE 'Europe/Podgorica'")`; upis jednog sata `2026-12-04T10:00Z` sa kWh → `DB::scalar('select extract(epoch from ts) from hourly_series')` = 1796378400; drugi upis istog (prošlog) sata sa drugim kWh vraća 0 i ne mijenja red.
  - `it('returns stored temperature and wind for a cell')` — poslije `writeForecast`, `storedWeather(['42.4375_19.2875' => [$id]], 2026-12-03T10:00Z, 2026-12-04T10:00Z)` ima 24 sata, a `['42.4375_19.2875']['2026-12-03T11:00:00Z']` je `temp 10.3`, `wind 1.12`.
  - `it('touches only the given roofs')` — `$a = SeriesFixtures::showcaseRoof()`, `$b = SeriesFixtures::roof()`; `touch([$a->id], 'forecast_fetched_at', $now)` → `$a` ima 2026-12-04T10:25Z, `$b` `null`; `touch([$a->id], 'grid_cell', $now)` baca `InvalidArgumentException`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Series/HourlySeriesWriterTest.php`

- [ ] **Step 3: Implementiraj** — zamrznuti sati: jedan upit `roof_id, ts` za `roof_id in (…)`, `ts <= $now`, `kwh_expected is not null`; `ts` iz baze normalizuj sa `CarbonImmutable::parse($value)->utc()` pa `PvEngineWire::timestamp()`. Svi redovi jednog `upsert` poziva imaju iste kolone.

- [ ] **Step 4: Pokreni — PASS** (ista komanda).

- [ ] **Step 5: Commit** — `git add app/Services/Series tests/Feature/Series && git commit -m "feat(series): hourly series writer with frozen past forecast"`

---

### Task 6: `CellSeriesFetcher`

**Files:**
- Modify: `app/Services/Series/CellSeriesFetcher.php`
- Test: `tests/Feature/Series/CellSeriesFetcherTest.php`

**Interfaces:**
- Consumes: `OpenMeteoClient` (Task 2), `PvEngineClient` i `PvEngineWire` (Task 3), `TrackedRoofRepository` (Task 4), `HourlySeriesWriter` (Task 5), `Parameters`; `FetchHourlySeries::handle(SeriesFetcher $fetcher)` (Faza A Task 8).
- Produces: `CellSeriesFetcher::run(): FetchReport` — `FetchReport(int $cells, int $roofs, int $hoursWritten, array $failedCells, CarbonImmutable $finishedAt)`; `cells` i `roofs` broje samo krovove iz `tracked()`; konstruktor prima zavisnosti iz Consumes (autowiring; vezivanje `SeriesFetcher` → `CellSeriesFetcher` je iz Faze A).

Redosljed u `run()` (algoritam koji potpisi ne određuju):
1. `$now = CarbonImmutable::now('UTC')`; `$to = $now->startOfHour()`; `$from = $to->subDay()`.
2. Krovovi iz `tracked()` (krovovi bez horizonta i neispravni su već izostavljeni), grupisani po `cell` (redosljed prvog pojavljivanja). Nema praćenih krovova → `FetchReport(0, 0, 0, [], now)` bez HTTP poziva i bez čitanja parametara.
3. `gamma_pdc` i `system_loss` preko `PvEngineWire::parameter()`, model preko `PvEngineWire::model()`; `MissingParameter` se ne hvata (posao pada i to se vidi u logu).
4. **Prognoza:** `forecast(<sve ćelije>)` jednom. `SourceUnavailable` → sve ćelije dobijaju `'forecast'` u `failedCells`; ćelija bez sati → isto. Za ostale ćelije jedan `simulate` (njihovi krovovi + `PvEngineWire::weatherHours()` po ćeliji); `SourceUnavailable` → `kwhByRoof = null` i te ćelije dobijaju `'forecast'`. Zatim `writeForecast`, pa `touch(…, 'forecast_fetched_at')` samo za krovove za koje je pv-engine vratio bar jedan sat.
5. **Satelit:** za svaku ćeliju `satellite($cell, $from, $to)`; `SourceUnavailable` ili prazan rezultat → `'satellite'`. Temperatura i vjetar iz `storedWeather()` (prognoza je upisana u koraku 4, a kad je ovog puta pala, koriste se raniji redovi); od `RadiationHour` + sačuvane temperature napravi `WeatherHour` i pošalji kroz `PvEngineWire::weatherHours()`; sat bez sačuvane temperature se ne šalje i ne upisuje. Jedan `simulate` za sve ćelije sa satima, `writeSatellite`, `touch(…, 'satellite_fetched_at')` kao u koraku 4.
6. Za svaki uhvaćen `SourceUnavailable`: `Log::warning('series.layer_failed', ['layer' => …, 'cells' => […], 'reason' => $e->getMessage()])`. Na kraju `Log::info('series.fetch', [...])` sa poljima izvještaja.

- [ ] **Step 1: Napiši testove koji padaju** (`Sleep::fake()`; `config(['voltis.pv_engine_url' => 'http://pv-engine.test'])`; `$this->seed(ParametersSeeder::class)`; `travelTo(CarbonImmutable::parse('2026-12-04T10:25:00Z'))` osim gdje piše drugačije; fake: `api.open-meteo.com/v1/forecast*` → `SeriesFixtures::forecast()`, `satellite-api.open-meteo.com/v1/archive*` → `SeriesFixtures::satellite()`, `pv-engine.test/simulate` → `SeriesFixtures::pvEngineEcho()`)
  Krovovi u svim testovima ovog fajla: samo preko `SeriesFixtures::showcaseRoof()` / `SeriesFixtures::roof()` („showcase krov" = `showcaseRoof()`).
  - `it('fills expected and measured hours for the showcase roof')` — samo showcase krov → izvještaj `cells 1`, `roofs 1`, `hoursWritten 407` (384 prognoza + 23 satelit), `failedCells []`; red `2026-12-04T10:00Z`: `kwh_expected 0.357`, `kwh_measured null`; red `2026-12-03T11:00Z`: `kwh_expected 0.411`, `kwh_measured 0.4312`; `forecast_fetched_at` i `satellite_fetched_at` = 2026-12-04T10:25Z.
  - `it('calls open-meteo once for all cells and the satellite once per cell')` — showcase + `SeriesFixtures::roof(['grid_cell' => '42.4625_19.2625'])` + `SeriesFixtures::roof()` (ćelija `42.4375_19.2875`); forecast fake → `SeriesFixtures::forecastForLocations(2)` → poslat 1 forecast zahtjev, 2 satelitska, 2 `simulate`; krov u ćeliji `42.4625_19.2625` ima `temp_c` 17.3 u `2026-12-04T10:00Z`; izvještaj `cells 2`, `roofs 3`.
  - `it('keeps the satellite layer when the forecast fails')` — forecast fake: `Http::sequence()` sa jednim uspješnim odgovorom pa tri 503. Pokretanje u 2026-12-04T09:25Z, pa `travelTo` 10:25Z i drugo pokretanje → drugi izvještaj `failedCells ['42.4375_19.2875' => ['forecast']]`; `forecast_fetched_at` ostaje 09:25Z; `satellite_fetched_at` = 10:25Z; jedini `pv-engine.test/simulate` zahtjev drugog pokretanja (satelit) ima 23 sata u `series['42.4375_19.2875']`, a sat `2026-12-04T09:00:00Z` u njemu ima `temp` iz snimka prognoze (temperatura iz prvog pokretanja).
  - `it('stores the weather but not the kwh when pv-engine is down')` — `pv-engine.test/simulate` uvijek 503 → `ghi_f` i `ghi_s` upisani, `kwh_expected` i `kwh_measured` svuda `null`, oba `*_fetched_at` `null`, `failedCells ['42.4375_19.2875' => ['forecast', 'satellite']]`.
  - `it('skips a roof without a horizon and computes the rest')` — showcase + `$bez = SeriesFixtures::roof(['horizon_json' => null])` (ista ćelija) → izvještaj `cells 1`, `roofs 1`, `failedCells []`; `hourly_series` nema nijedan red za `$bez`; `$bez` ima oba `*_fetched_at` `null`; u svakom poslatom `pv-engine.test/simulate` tijelu `roofs` sadrži samo `id` showcase krova.
  - `it('does nothing without tracked roofs', ...)->with([...])` — dataset: bez krovova; samo `SeriesFixtures::roof(['horizon_json' => null])` → `cells 0`, `roofs 0`, `hoursWritten 0`; `Http::assertNothingSent()`.
  - `it('runs from the hourly job')` — showcase krov; `FetchHourlySeries::dispatchSync()` → `hourly_series` ima 384 reda za taj krov.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Series/CellSeriesFetcherTest.php`

- [ ] **Step 3: Implementiraj `run()`** po redosljedu iznad; rezultat `simulate` pretvori u `array<int, array<string, float>>` sa ključem sata `PvEngineWire::timestamp($hour['ts'])`.

- [ ] **Step 4: Pokreni — PASS**; zatim `php artisan test --compact tests/Feature/Series` → sve PASS.

- [ ] **Step 5: Commit** — `git add app/Services/Series tests/Feature/Series && git commit -m "feat(series): hourly cell series fetcher"`

---

### Task 7: Integracija i završna provjera

**Files:** – (provjera; ako nešto ne prođe, ispravka samo u fajlovima toka)

- [ ] **Step 1: Ugovorni testovi toka (README pravilo 6)** — skini `->skip('tok: series')` sa testova nađenih u Task 1 Step 5 (ako ih ima) i obriši tri reda `// tok: series` (`OpenMeteoClient`, `PvEngineClient`, `SeriesFetcher`) iz dataset-a `NotImplemented` u `tests/Feature/Foundation/ContainerTest.php`; ništa drugo u tom fajlu. `php artisan test --compact tests/Feature/Foundation/ContainerTest.php` → PASS.
- [ ] **Step 2: Stvarni izvori (jednom, sa mreže, van testova)** — ako je pv-engine spojen u `main` (`git log main --merges --oneline | grep pv-engine`), prvo `git merge main` i pokreni pv-engine u pozadini (`uv run --directory pv-engine uvicorn pv_engine.main:app --host 127.0.0.1 --port 8001`). Zatim:

```bash
php artisan migrate:fresh --seed
php artisan tinker --execute 'dump(app(App\Contracts\SeriesFetcher::class)->run());'
```

Expected sa pv-engine-om: `roofs 8` (seed daje horizont svim krovovima; manje → u logu potraži `series.roof_skipped` i javi orkestratoru razlog, ne mijenjaj seed), `cells` = `select count(distinct grid_cell) from roofs` (7 po dizajn specu §9 + showcase), `failedCells []`, i `select count(*) from hourly_series where kwh_expected is not null` > 0. Bez pv-engine-a: svaka ćelija ima `['forecast', 'satellite']`, a `ghi_f` i `ghi_s` su upisani — u poruci orkestratoru napiši „integracija sa pv-engine čeka". Ako satelit vrati 400 zbog imena parametra, provjeri https://open-meteo.com/en/docs/satellite-radiation-api, ispravi konstantu i očekivanje u Task 2 testu, ponovi Task 2 Step 4 i ovaj korak.
- [ ] **Step 3: Cijeli paket** — `php artisan test --compact` → sve PASS ili SKIPPED (skip samo sa razlogom drugog toka).
- [ ] **Step 4: Stil i statika** — `vendor/bin/pint --dirty --format agent`, `vendor/bin/phpstan analyse` → bez grešaka.
- [ ] **Step 5: Vlasništvo** — `git diff --name-only main...HEAD` → samo putanje pod `app/Services/Sources/OpenMeteo/`, `app/Services/Sources/PvEngine/`, `app/Services/Series/`, `tests/Feature/Series/` i `tests/Feature/Foundation/ContainerTest.php` (u njemu `git diff main...HEAD -- tests/Feature/Foundation/ContainerTest.php` pokazuje samo tri obrisana reda).
- [ ] **Step 6: Commit** (ako su Step 1–4 nešto promijenili) — `git commit -am "chore(series): final checks"`
- [ ] **Step 7: Javi** — `hc send t151 "tok series: gotovo, stream/series, Open-Meteo i pv-engine klijenti + CellSeriesFetcher; prošli sati prognoze se ne prepisuju; krov bez horizonta se preskače; integracija sa pv-engine <provjerena|čeka>"`.
