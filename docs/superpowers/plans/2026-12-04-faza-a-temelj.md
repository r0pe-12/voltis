# Faza A — temelj i ugovori — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Postaviti bazu, zavisnosti, kompletnu šemu, modele, pomoćne klase, ugovore (interfejsi, DTO, rute, JSON primjeri, TS tipovi), prazne implementacije, izgled aplikacije i kostur pv-engine-a, tako da 17 tokova Faze B radi paralelno bez diranja zajedničkih fajlova.

**Architecture:** Laravel 13 monolit sa Inertia/React frontendom i odvojenim Python servisom (`pv-engine`). Faza A je vlasnik svih zajedničkih fajlova (§7 dizajn speca): migracije, modeli, `app/Support`, `app/Contracts`, provider sa vezivanjem interfejsa, fajlovi ruta po modulu sa praznim kontrolerima, JSON primjeri u `resources/js/fixtures/` (jedini izvor istine za ugovore — čitaju ih i Pest i vitest), TS tipovi, store-ovi i layout. Tokovi poslije samo popunjavaju tijela svojih klasa i stranica.

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, PostgreSQL 18 + PostGIS, Redis; React 19, TypeScript, Inertia 3, Tailwind v4, shadcn, Wayfinder, vite-plus (`vp`); Python 3.12, FastAPI, Pydantic, pvlib (uv).

**Spec:** `docs/superpowers/specs/2026-12-04-voltis-design.md` (dizajn spec) i `docs/SPEC.md` (dogovor tima). Dizajn: `docs/design/` (`export/*.png`, `tokens.json`, `MOTION.md`, `data/real-data.json`).

## Global Constraints

- Jezik UI-ja: crnogorski, latinica, ijekavica. Na landingu bez stručnih izraza (azimut, nagib, kWh/kWp, neto mjerenje, kalibracija). Kod, tabele, rute i komentari na engleskom.
- „Nema konstanti u kodu": svaka tarifa, cijena, faktor i gubitak živi u tabeli `parameters` sa izvorom (URL) i datumom važenja; nepotvrđeno → `needs_source = true`.
- „Nema izmišljenih vrijednosti": kad izvor ne odgovori, posljednji sačuvani podatak sa datumom ili jasna poruka.
- Konvencije (dizajn spec §4): aspect 0 = jug, −90 = istok, 90 = zapad, ±180 = sjever; `pvlib_az = (aspect + 180) mod 360`; horizont = 36 vrijednosti od sjevera u smjeru kazaljke na 10°; PVGIS `printhorizon` = 49 tačaka na 7,5° sa `A` 0 = jug; vrijeme u UTC, dnevni zbir po `Europe/Podgorica`; `wind_speed_unit=ms`; albedo 0,2, izotropno nebo.
- Pregledač nikad ne zove javne izvore direktno (SPEC §5). Bez Google servisa — ni Google Fonts (fontovi preko `@fontsource`).
- Nijedan test ne izlazi na mrežu: `Http::preventStrayRequests()` u svim Feature testovima.
- Nijedan tok Faze B ne mijenja `composer.json`, `package.json`, migracije, modele, `app/Support`, `app/Contracts`, `app/Providers/VoltisServiceProvider.php`, `resources/js/types/contracts.ts`, `resources/js/fixtures/`, `resources/js/stores/`, layout ni `resources/css/app.css`. Zato ih Faza A pravi kompletne.
- Geometrija u bazi je uvijek SRID 4326; površine u metrima se računaju u UTM 34N (`EPSG:32634`).
- Formatiranje brojeva u UI-ju: `sr-Latn-ME` (1.280; 3,9).

## Review Focus

1. **SRID zabuna (3857 ↔ 4326)** pri upisu eMapa obrisa — krov 2090/144 upisan iz `real-data.json` mora imati površinu 159,93 m² ± 2 % u UTM 34N. → test u Task 4.
2. **Tačka tačno na granici ćelije 0,025°** (npr. lat 42.425, lng 19.25) — mora pasti u ćeliju čiji je to donji rub, uvijek istu. → test u Task 5.
3. **Parametar bez vrijednosti** (`value = null`, `needs_source = true`) ne smije da obori računicu nego da vrati `null` do UI-ja; nepostojeći ključ baca `MissingParameter`. → test u Task 5.
4. **Horizont preko sjevera** (PVGIS daje `A = −180` i `A = 180` za istu tačku) — vrijednost za 0° mora biti 3,8 za krov 2090/144, bez skoka. → test u Task 5.
5. **Raskorak ugovora** između JSON primjera, TS tipova i backend odgovora — svaki primjer mora proći TS tip (`satisfies`) i Pest pomoćnu provjeru strukture. → testovi u Task 9 i Task 10.

---

### Task 1: PostGIS, test baza i zaštita od mreže u testovima

**Files:**
- Modify: `phpunit.xml` (env za bazu)
- Modify: `tests/Pest.php`
- Modify: `.env`, `.env.example`
- Create: `config/voltis.php`
- Create: `database/migrations/2026_12_04_000000_enable_postgis.php`
- Create: `lang/cnr/validation.php` (+ `php artisan lang:publish` za strukturu)
- Test: `tests/Feature/Foundation/DatabaseTest.php`

**Interfaces:**
- Produces: `config('voltis.*')` ključevi: `pv_engine_url`, `nominatim_user_agent`, `emapa_base_url`, `overture_release`, `import_bbox`, `llm_enabled`, `demo_email`, `grid_cell_deg` (0.025), `timezone` (`Europe/Podgorica`).

- [x] **Step 1: Instaliraj alate i bazu za testove**

```bash
brew install postgis duckdb tippecanoe
createdb -h 127.0.0.1 voltis_testing
psql -h 127.0.0.1 -d voltis -c "CREATE EXTENSION IF NOT EXISTS postgis; CREATE EXTENSION IF NOT EXISTS pg_trgm;"
psql -h 127.0.0.1 -d voltis -c "SELECT PostGIS_Version();"
```

Expected: verzija PostGIS-a (npr. `3.7 USE_GEOS=1 …`). Ako `CREATE EXTENSION postgis` padne zbog Postgres-a 18, prijavi orkestratoru (`hc send`) prije bilo čega drugog — ne mijenjaj verziju Postgres-a na svoju ruku.

- [x] **Step 2: Napiši test koji pada**

`tests/Feature/Foundation/DatabaseTest.php`:
- `it('has postgis and pg_trgm')` — `DB::scalar('select PostGIS_Version()')` nije prazno; `DB::scalar("select count(*) from pg_extension where extname = 'pg_trgm'")` = 1.
- `it('blocks stray http in tests')` — `expect(fn () => Http::get('https://example.com'))->toThrow(Illuminate\Http\Client\StrayRequestException::class)`.
- `it('speaks Montenegrin in validation')` — `__('validation.required', ['attribute' => 'email'])` sadrži `obavezno`.

- [x] **Step 3: Pokreni — očekuje se FAIL** (`php artisan test --compact tests/Feature/Foundation/DatabaseTest.php`; sqlite nema PostGIS)

- [x] **Step 4: Podesi**
- `phpunit.xml`: samo `DB_CONNECTION=pgsql` (obriši `DB_DATABASE` i `DB_URL` iz phpunit.xml — ime test baze dolazi iz `.env.testing`, da svaki worktree toka ima svoju).
- `.env.testing` (van gita; dodaj u `.gitignore`): kopija `.env` sa `APP_ENV=testing`, `DB_DATABASE=voltis_testing`, `CACHE_STORE=array`, `SESSION_DRIVER=array`, `QUEUE_CONNECTION=sync`, `MAIL_MAILER=array`. U `.env.example` dodaj napomenu da se pravi `.env.testing`.
- `.gitignore`: dodaj `/.worktrees/`, `/.env.testing` i `/public/tiles/*.pmtiles` (pločice se grade skriptom, ne čuvaju u gitu).
- `tests/Pest.php`: `pest()->extend(TestCase::class)->use(RefreshDatabase::class)->beforeEach(fn () => Http::preventStrayRequests())->in('Feature');` Ukloni primjer `toBeOne` i `something()`.
- Migracija `enable_postgis`: `CREATE EXTENSION IF NOT EXISTS postgis` i `pg_trgm` u `up()`; `down()` ništa ne briše.
- `config/voltis.php` sa ključevima iz Interfaces; vrijednosti iz `.env` (`PV_ENGINE_URL=http://127.0.0.1:8001`, `NOMINATIM_USER_AGENT="Voltis/0.1 (studentski projekat)"`, `EMAPA_BASE_URL=https://emapa.me`, `OVERTURE_RELEASE=`, `IMPORT_BBOX=18.43,41.85,20.36,43.56` (cijela Crna Gora; jedan ili više okvira odvojenih sa `;`), `LLM_ENABLED=false`, `VOLTIS_DEMO_EMAIL=demo@voltis.test`). Iste ključeve upiši u `.env.example` (bez tajni).
- `.env`: `SESSION_DRIVER=redis`, `CACHE_STORE=redis`, `QUEUE_CONNECTION=redis`, `APP_LOCALE=cnr`, `APP_FALLBACK_LOCALE=en`; `APP_TIMEZONE` ostaje `UTC`.
- `lang/cnr/validation.php`: sve poruke na crnogorskom (ijekavica), npr. `'required' => 'Polje :attribute je obavezno.'`.

- [x] **Step 5: Pokreni — očekuje se PASS**

- [x] **Step 6: Commit** — `feat(foundation): postgis, testing database, stray request guard`

---

### Task 2: Zavisnosti, fontovi, shadcn i dev procesi

**Files:**
- Modify: `package.json`, `package-lock.json`, `composer.json`, `composer.lock`
- Modify: `vite.config.ts`
- Modify: `app/Providers/AppServiceProvider.php`
- Create: `components.json`, `resources/js/components/ui/*` (shadcn)
- Create: `resources/js/test/setup.ts` (jest-dom, `cleanup`, jsdom dodaci)
- Test: `tests/Feature/Foundation/DevProcessesTest.php`

**Interfaces:**
- Produces: npm skripta `test` (`vp test run --passWithNoTests`); dev procesi `queue`, `logs`, `vite`, `scheduler`, `pv-engine` (bez `server` — Herd servira sajt); shadcn komponente u `resources/js/components/ui/`.

- [x] **Step 1: Napiši test koji pada** — `it('registers the voltis dev processes')`: `Artisan::call('dev:list')`; izlaz sadrži `scheduler` i `pv-engine`, a ne sadrži `server`.

- [x] **Step 2: Pokreni — FAIL**

- [x] **Step 3: Instaliraj i podesi**

```bash
npm install maplibre-gl pmtiles zustand @pdf-lib/fontkit recharts pdf-lib jszip date-fns three @react-three/fiber @react-three/drei motion @fontsource/bricolage-grotesque @fontsource/ibm-plex-sans @fontsource/ibm-plex-mono
npm install -D @types/three jsdom @testing-library/react @testing-library/jest-dom
composer require league/csv
npx shadcn@latest init        # TS, CSS: resources/css/app.css, alias @/components, @/lib/utils
npx shadcn@latest add button input label select slider toggle-group tabs dialog sheet popover tooltip badge sonner separator skeleton progress checkbox radio-group
```

Bez `--legacy-peer-deps`. Ako neki paket traži nekompatibilan peer, prijavi orkestratoru.

- `vite.config.ts`: `bunny('Instrument Sans')` zamijeni sa `fontsource('Bricolage Grotesque', { alias: 'display', weights: [500, 600, 700] })`, `fontsource('IBM Plex Sans', { alias: 'sans', weights: [400, 500, 600] })`, `fontsource('IBM Plex Mono', { alias: 'mono', weights: [400, 500] })`; dodaj `test: { environment: 'jsdom', include: ['resources/js/**/*.test.{ts,tsx}'], setupFiles: ['resources/js/test/setup.ts'] }`.
- `resources/js/test/setup.ts`: `import '@testing-library/jest-dom/vitest'`; `afterEach(cleanup)`; jsdom dodaci koje Radix/MapLibre/motion traže: `ResizeObserver`, `IntersectionObserver`, `window.matchMedia`, `Element.prototype.hasPointerCapture`/`setPointerCapture`/`releasePointerCapture`, `Element.prototype.scrollIntoView`. Tokovi ih ne prave sami.
- `package.json`: `"test": "vp test run --passWithNoTests"`.
- `AppServiceProvider::boot()`: `DevCommands::except('server')`, `DevCommands::artisan('schedule:work', 'scheduler')`, `DevCommands::register('uv run --directory pv-engine uvicorn pv_engine.main:app --host 127.0.0.1 --port 8001 --reload', 'pv-engine')`.

- [x] **Step 4: Provjeri** — test PASS; `npm run types:check`, `npm run build`, `npm run test` prolaze.

- [x] **Step 5: Commit** — `feat(foundation): dependencies, fonts, shadcn, dev processes`

---

### Task 3: Kompletna šema baze

**Files:**
- Modify: `database/migrations/0001_01_01_000000_create_users_table.php` (bez `password`, `email_verified_at`, `password_reset_tokens`, `sessions`)
- Create: po jedna migracija za svaku tabelu ispod (`2026_12_04_0000NN_create_<table>_table.php`, redom kao u tabeli)
- Test: `tests/Feature/Foundation/SchemaTest.php`

**Interfaces:**
- Produces: tabele i kolone tačno ovako (geometrija preko `$table->geometry(..., subtype: ..., srid: 4326)` + `spatialIndex`):

| Tabela | Kolone (tip; `?` = nullable) | Ključevi i indeksi |
|---|---|---|
| `users` | id, email (unique), name?, remember_token?, timestamps | |
| `magic_link_tokens` | id, user_id (fk cascade), token_hash (char 64, unique), expires_at, used_at?, created_at | |
| `buildings` | id (text PK, Overture GERS), geom (multipolygon), class?, height (real?), num_floors (smallint?), roof_shape?, roof_direction (real?), source?, imported_at | gist(geom) |
| `buildings_emapa` | id (bigint PK, bez autoincrementa), parcel_no, cadastral_municipality, municipality, area_m2 (real), height_m (real?), roof_code?, geom (multipolygon), fetched_at | gist(geom) |
| `parcels` | id (bigint PK), parcel_no, cadastral_municipality, municipality, geom (multipolygon), fetched_at | gist(geom) |
| `addresses` | id, label, settlement, street, house_no?, lat (decimal 9,6), lng (decimal 9,6), point (point), source, fetched_at | unique(label, lat, lng); gist(point); gin(label gin_trgm_ops) |
| `streets` | id (bigint PK), name, geom (multilinestring), source, fetched_at | gist(geom); gin(name gin_trgm_ops) |
| `montenegro_border` | id (int PK), geom (multipolygon) | gist(geom) |
| `grid_cells` | cell (string PK), lat (double), lng (double), optimal_specific_yield (real?), fetched_at? | |
| `roofs` | id, user_id (fk cascade), building_id (text?, fk nullOnDelete), emapa_building_id (bigint?), geom (polygon), area_m2 (real), roof_type (`flat`\|`mono`\|`gable`), tilt_deg (real), aspect_deg (real), usable_factor (real?), kwp (real), connection_kw (real), phases (smallint), building_type (`house`\|`apartment_building`\|`other`), has_discount (bool), horizon_json (jsonb? — tačno `list<float>` od 36 vrijednosti, kombinovani horizont, §4 dizajn speca), grid_cell (string), label (text?), is_showcase (bool, default false), forecast_fetched_at?, satellite_fetched_at?, timestamps | index(grid_cell); gist(geom); partial unique(is_showcase) where is_showcase |
| `assessments` | id (uuid PK), roof_id (fk nullOnDelete ?), lat, lng (double), tilt_deg, aspect_deg, kwp (real), kwh_year (real), kwh_month (jsonb), specific_yield (real), horizon_hash (char 40), inputs (jsonb), roof_geometry (jsonb), horizon (jsonb), in_montenegro (bool), rules_fired (jsonb), economics (jsonb? — `null` van Crne Gore), source_version, fetched_at, timestamps | |
| `hourly_series` | roof_id (fk cascade), ts (timestamptz), ghi_f, dni_f, dhi_f, ghi_s, dni_s, dhi_s, temp_c, wind_ms, kwh_expected, kwh_measured (sve real?), updated_at | PK(roof_id, ts) |
| `actual_production` | roof_id (fk cascade), day (date), kwh (real), source (`manual`\|`csv`\|`inverter`), created_at | PK(roof_id, day) |
| `calibrations` | roof_id (PK, fk cascade), k (real?), window_days (int), deviation_before_pct (real?), deviation_after_pct (real?), computed_at | |
| `parameters` | key, valid_from (date), value (decimal 14,6 ?), unit?, valid_to (date?), source_label, source_url?, source_date (date?), needs_source (bool), note (text?) | PK(key, valid_from) |
| `document_packs` | id, assessment_id (uuid fk cascade), user_id (fk cascade), step_status (jsonb), dates (jsonb), timestamps | |

Sva vremena su `timestampTz`. `cache`, `jobs`, `failed_jobs` ostaju iz skeleta.

- [x] **Step 1: Napiši test koji pada** — `SchemaTest`: za svaku tabelu `Schema::hasColumns(<tabela>, [<kolone>])` je `true`; `DB::select("select f_table_name, f_geometry_column, type, srid from geometry_columns")` sadrži `roofs.geom POLYGON 4326`, `addresses.point POINT 4326`, `streets.geom MULTILINESTRING 4326`, `buildings.geom MULTIPOLYGON 4326`; `users` nema kolonu `password`.
- [x] **Step 2: Pokreni — FAIL**
- [x] **Step 3: Napiši migracije** (`php artisan make:migration --no-interaction`; GIN trigram indeksi preko `DB::statement`)
- [x] **Step 4: `php artisan migrate:fresh` i test — PASS**
- [x] **Step 5: Commit** — `feat(foundation): full database schema`

---

### Task 4: Modeli, factory klase i rad sa geometrijom

**Files:**
- Create: `app/Support/Geo.php`
- Create: `app/Models/{MagicLinkToken,Building,BuildingEmapa,Parcel,Address,Street,MontenegroBorder,GridCell,Roof,Assessment,HourlySeries,ActualProduction,Calibration,Parameter,DocumentPack}.php`; Modify: `app/Models/User.php`
- Create: factory za svaki model sa podacima (`database/factories/*Factory.php`); Modify: `UserFactory.php`
- Test: `tests/Feature/Foundation/ModelsTest.php`

**Interfaces:**
- Produces `App\Support\Geo` (statičke metode, vraćaju `Illuminate\Contracts\Database\Query\Expression`):
  - `fromGeoJson(array $geometry): Expression` → `ST_SetSRID(ST_GeomFromGeoJSON('<json>'), 4326)`
  - `fromWebMercatorGeoJson(array $geometry): Expression` → `ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON('<json>'), 3857), 4326)`
  - `multi(Expression $geom): Expression` → `ST_Multi(...)`
  - `point(float $lat, float $lng): Expression` → `ST_SetSRID(ST_MakePoint(lng, lat), 4326)`
  - `selectGeoJson(string $column = 'geom', ?string $as = null): Expression` → `ST_AsGeoJSON(col)::json as <as|col_geojson>`
  - `areaM2(string $column = 'geom'): Expression` → `ST_Area(ST_Transform(col, 32634))`
  JSON se ubacuje preko `DB::escape()`, nikad konkatenacijom korisničkog teksta bez escape-a.
- Modeli: `User hasMany roofs, documentPacks, magicLinkTokens`; `Roof belongsTo user, building; hasMany hourlySeries, actualProduction, assessments; hasOne calibration`; `Assessment` koristi `HasUuids`, `belongsTo roof`; `HourlySeries` i `ActualProduction` sa kompozitnim ključem (`$incrementing = false`, upsert preko query buildera); `Parameter` bez auto ID-a. Cast-ovi: jsonb → `array`, bool → `boolean`, vremena → `immutable_datetime`. Geometrijske kolone nijesu u `$fillable`; upisuju se preko `Geo`.
- Vremena po modelu (tačno kao kolone u Task 3): `HourlySeries` `CREATED_AT = null`; `ActualProduction` i `MagicLinkToken` `UPDATED_AT = null`; `Calibration` `$primaryKey = 'roof_id'`, `$incrementing = false`, `$timestamps = false`, `$fillable = ['roof_id', 'k', 'window_days', 'deviation_before_pct', 'deviation_after_pct', 'computed_at']`; `Parameter`, `GridCell`, `Building`, `BuildingEmapa`, `Parcel`, `Address`, `Street`, `MontenegroBorder` `$timestamps = false`.
- Oblici JSON kolona `assessments.roof_geometry`, `assessments.economics` i `assessments.rules_fired` su tačno oni iz plana `2026-12-04-tok-pvgis-assess.md`; `AssessmentFactory` i seed ih koriste.
- `AssessmentFactory` ima stanje `showcase()` = procjena krova 2090/144 iz `real-data.json` (isti sadržaj koji upisuje seed u Task 6); stanje postavlja `roof_id` na `Roof::factory()->showcase()` samo kad `roof_id` nije dat — uz postojeći krov se zove `Assessment::factory()->showcase()->create(['roof_id' => $roof->id])`, nikad `->for($roof)` (Laravel rješava `for()` prije stanja, pa bi stanje napravilo drugi showcase krov i prekršilo `partial unique(is_showcase)`; odluka N4); `inputs` je tačno sadržaj `resources/js/fixtures/assess.request.json` (Task 9).
- `RoofFactory` ima stanje `showcase()` sa obrisom iz `docs/design/data/real-data.json` (`roof.outline_lonlat`), `aspect_deg = 55` (metoda iz SPEC §6.1, kao `roof_geometry` showcase procjene; odluka N6), `tilt_deg = 30`, `roof_type = gable`, `kwp = 3.9`, `grid_cell = '42.4375_19.2875'`, `label = 'Podgorica, kod ugla Dositeja Obradovića i Aerodromske'`, `horizon_json` = `horizon.terrain_36_from_north_cw` iz `real-data.json`, `is_showcase = true`.
- `assessments.inputs` je tačno tijelo `AssessRequest` (Task 9), `assessments.horizon` je `{terrain: list<float>(36), buildings: list<float>(36)|null, combined: list<float>(36)}`, `assessments.kwp > 0`.

- [ ] **Step 1: Napiši testove koji padaju** (`ModelsTest`):
  - `it('stores the showcase roof with its real area')` — `Roof::factory()->showcase()->create()`; `Roof::query()->select(Geo::areaM2())->value('st_area')` je 159,93 ± 2 %.
  - `it('converts an eMapa web-mercator polygon to 4326')` — upis `docs/design/data/raw/emapa_objekti_at.json` geometrije preko `Geo::fromWebMercatorGeoJson` u `buildings_emapa`; centroid je 42,43226 / 19,27724 ± 0,00005.
  - `it('deletes roofs and series with the user')` — brisanje korisnika briše njegove `roofs`, `hourly_series`, `actual_production`.
  - `it('gives assessments uuid keys')`.
- [ ] **Step 2: Pokreni — FAIL**
- [ ] **Step 3: Implementiraj modele, factory klase i `Geo`**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(foundation): models, factories, geometry helpers`

---

### Task 5: Pomoćne klase (ćelija, azimut, horizont, parametri, izvori)

**Files:**
- Create: `app/Support/{GridCell,Aspect,Horizon,Parameters,ParameterValue,Sources,Sourced,ImportBbox,OrientationFactor}.php`
- Create: `app/Exceptions/{MissingParameter,SourceUnavailable,NotImplemented}.php`
- Test: `tests/Unit/Support/AspectTest.php`, `tests/Feature/Support/{GridCellTest,HorizonTest,ParametersTest,SourcesTest,OrientationFactorTest,ImportBboxTest}.php` (GridCell, Horizon i ImportBbox čitaju `config()`/`base_path()`, OrientationFactor bazu, pa idu u Feature)

**Interfaces (Produces):**
- `GridCell::forPoint(float $lat, float $lng): string` — centar ćelije 0,025° (`config('voltis.grid_cell_deg')`), format `%.4f_%.4f`; tačka na donjem rubu pripada toj ćeliji. `GridCell::center(string $cell): array{lat: float, lng: float}`.
- `Aspect::toCompass(float $aspect): float` (0–360); `Aspect::fromCompass(float $compass): float` (−180 < x ≤ 180); `Aspect::label(float $aspect): string` — jedno od `jug, jugozapad, zapad, sjeverozapad, sjever, sjeveroistok, istok, jugoistok` (sektori po 45° oko 0, 45, 90…).
- `Horizon::fromPvgisProfile(array $profile): array` (36 float-ova, 1 decimala, linearna interpolacija preko kompasa, periodično na 360°); `Horizon::combine(array $terrain, ?array $buildings): array` (maksimum po pravcu); `Horizon::hash(array $horizon): string` (sha1 od JSON-a niza sa 1 decimalom).
- `Parameters` (singleton): `get(string $key, ?CarbonInterface $at = null): ParameterValue` (važeći red = `valid_from` ≤ datum i (`valid_to` null ili ≥ datum); kad ih ima više, pobjeđuje najkasniji `valid_from`; baca `MissingParameter` kad nema nijednog); `value(string $key): ?float`; `all(): Collection` (ParameterValue; po jedan red za svaki ključ — onaj koji `get($key)` vraća danas; ključ bez važećeg reda se izostavlja). Keš 10 min, ključ `voltis.parameters`.
- `ParameterValue` (readonly): `key`, `value: ?float`, `unit: ?string`, `sourceLabel: string`, `sourceUrl: ?string`, `sourceDate: ?string`, `needsSource: bool`, `validFrom: string`, `validTo: ?string`; `toSourceInfo(): array{label: string, url: ?string, date: ?string, needs_source: bool}`.
- `Sources::info(string $src): array{label, url, date, needs_source}` za `pvgis`, `open-meteo-forecast`, `open-meteo-satellite`, `overture`, `emapa`, `nominatim`, `osm`, `voltis`, `user`, `rules`, `law:oie` (Zakon o OIE, Sl. list CG 82/24), `law:153-dev` (CEDIS Procedura 153-DEV v1), `law:izgradnja` (Zakon o izgradnji objekata 114/26) — URL-ovi iz SPEC §21 — i `param:<key>` (preko `Parameters`); `Sources::collect(array $srcKeys): array<string, array>`.
- `Sourced::of(mixed $value, string $src, ?string $unit = null): array{value: mixed, unit?: string, src: string}`.
- `OrientationFactor` je **instanca** (`__construct(private Parameters $parameters)`), uvijek se injektuje (nema statičkih metoda; zapis `forAspect(...)` u planovima znači metodu instance):
  - `forAspect(float $aspectDeg): ?float` — aspect se svede na (−180, 180]; linearna interpolacija tačaka (−180, `orientation_yield_north_30`), (−90, `…_east_30`), (−45, `…_southeast_30`), (0, `…_south_30`), (45, `…_southwest_30`), (90, `…_west_30`), (180, `…_north_30`), podijeljeno sa `orientation_yield_optimum`; `null` kad je bilo koja od tih vrijednosti `null`; nepostojeći ključ → `MissingParameter`.
  - `forRidge(float $ridgeBearingDeg): ?float` — vode gledaju na kompas `ridge ± 90`; aspect = `Aspect::fromCompass`; vraća veći `forAspect` od dvije vode.
  - Koriste je `buildings-import` (potencijal pločica) i `pvgis-assess` (R6 varijante); nijedan tok ne pravi svoju kopiju ni svoj `OrientationFactorTest`.
- `ImportBbox::boxes(): list<array{xmin: float, ymin: float, xmax: float, ymax: float}>` (čita `config('voltis.import_bbox')`; format je jedan ili više okvira `xmin,ymin,xmax,ymax` odvojenih sa `;`) — prazan string ili okvir koji nije tačno četiri broja → `InvalidArgumentException`. `ImportBbox::contains(float $lat, float $lng): bool` — `false` kad `boxes()` baca (prazan ili neispravan okvir), inače `true` kad je tačka u bar jednom okviru (granice uključive).
- `SourceUnavailable(string $source, string $reason)`, `MissingParameter(string $key)`, `NotImplemented(string $what)`.

- [ ] **Step 1: Napiši testove koji padaju** (tačne vrijednosti):
  - GridCell: `forPoint(42.4411, 19.2636) === '42.4375_19.2625'`; `forPoint(42.43226, 19.27724) === '42.4375_19.2875'`; `forPoint(42.425, 19.25) === '42.4375_19.2625'`; `center('42.4375_19.2875') === ['lat' => 42.4375, 'lng' => 19.2875]`.
  - Aspect: `toCompass(0) = 180`, `toCompass(-90) = 90`, `toCompass(90) = 270`, `toCompass(180) = 0`, `toCompass(-180) = 0`; `fromCompass(234.4) ≈ 54.4`; `fromCompass(0) = 180`; `label(54) = 'jugozapad'`, `label(-2) = 'jug'`, `label(-90) = 'istok'`, `label(180) = 'sjever'`.
  - Horizon: `fromPvgisProfile` nad `docs/design/data/raw/pvgis_horizon.json` daje tačno `horizon.terrain_36_from_north_cw` iz `docs/design/data/real-data.json` (prvi element 3,8; deveti 5,3); `combine([1,2,…], [3,0,…])` uzima maksimum; `hash` dva ista niza je isti.
  - Parameters (`ParametersSeeder` nastaje tek u Task 6, pa test **sam upisuje svoje redove** u `parameters`; vrijednosti su testne, ne seed-ovane): red `price_per_kwp` = 1000 sa `needs_source` true → `get('price_per_kwp')->value === 1000.0` i `needsSource === true`; red `energy_price_vt` sa `value` null (`needs_source` true) → `value('energy_price_vt') === null`; `get('nepostoji')` baca `MissingParameter`; red sa `valid_to` u prošlosti se ne vraća; dva važeća reda istog ključa (`valid_from` 2026-01-01 i 2027-01-01, oba `valid_to` null) → na 2027-01-03 vraća se drugi, na 2026-12-04 prvi, a `all()` (vrijeme testa 2026-12-04) ima taj ključ tačno jednom, sa vrijednošću prvog reda.
  - Sources (test sam upisuje red `price_per_kwp` sa `needs_source` true): `info('param:price_per_kwp')['needs_source'] === true`; `collect(['pvgis','param:price_per_kwp'])` ima oba ključa.
  - OrientationFactor (`beforeEach` sam upisuje u tabelu `parameters` 8 redova `orientation_yield_*` sa vrijednostima iz tabele Task 6 — optimum 1411, south 1402, southeast 1325, southwest 1314, east 1123, west 1109, north 767, flat_0 1185; `valid_from` 2026-01-01, `needs_source` false — jer `ParametersSeeder` nastaje tek u Task 6; instanca `app(OrientationFactor::class)`; delta 1e-6): `forAspect(0)` = 1402/1411; `forAspect(-45)` = 1325/1411; `forAspect(22.5)` = 1358/1411; `forAspect(90)` = 1109/1411; `forRidge(144.4)` = (1314 − 205 · 9,4/45)/1411 ≈ 0,900905 (krov 2090/144: jugozapadna voda, aspect 54,4); `forRidge(324.4)` isto; `forRidge(90)` = 1402/1411 (sljeme istok–zapad → jug); `forRidge(0)` i `forRidge(180)` = 1123/1411 (istok bolji od zapada); `forAspect(135)` = (1109 + 767)/2/1411; `forAspect(-180)` = `forAspect(180)` = 767/1411; `forAspect(540)` = `forAspect(180)`; `DB::table('parameters')->where('key', 'orientation_yield_west_30')->update(['value' => null])` → `forAspect(60)` je `null`; obrisan red `orientation_yield_optimum` → `MissingParameter`. (Izmjene parametara uvijek prije prvog čitanja — `Parameters` kešira.)
  - ImportBbox: `'18.43,41.85,20.36,43.56'` → `boxes()` === `[['xmin' => 18.43, 'ymin' => 41.85, 'xmax' => 20.36, 'ymax' => 43.56]]`, `contains(42.43226, 19.27724)` `true`; dva okvira `'19.18,42.38,19.32,42.52;18.90,42.72,19.00,42.84'` → dva elementa, `contains(42.78, 18.95)` `true`, `contains(42.0683, 19.5126)` `false` (tačka van); dataset `''`, `'19.18,42.38,19.32'`, `'19.18,42.38,19.32,42.52;oops'` → `boxes()` baca `InvalidArgumentException`, a `contains(42.43226, 19.27724)` je `false`.
- [ ] **Step 2: Pokreni — FAIL**
- [ ] **Step 3: Implementiraj klase sa potpisima iz Interfaces**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(foundation): grid cell, aspect, horizon, parameters, sources`

---

### Task 6: Seed-ovi — parametri, granica CG, demo krovovi

**Files:**
- Create: `database/seeders/{ParametersSeeder,MontenegroBorderSeeder,DemoRoofsSeeder}.php`; Modify: `DatabaseSeeder.php`
- Create: `database/seeders/data/montenegro-border.geojson`, `database/seeders/data/demo_roofs.geojson`
- Test: `tests/Feature/Foundation/SeedersTest.php`

**Interfaces:**
- Produces: parametri (ključ, vrijednost, jedinica, `valid_from`, izvor, `needs_source`). Vrijednosti iz primarnih izvora su odluka P1 (`review/2026-12-04-odluke.md`, „Treći krug"; istraživanje `review/2026-12-05-tarife-istrazivanje.md`): cijene energije i mreže su EUR/kWh **bez PDV-a**, `price_per_kwp` je bruto cijena **sa PDV-om**. Nijedan red nema `valid_to` (`null`); kad ključ ima više redova, važi onaj sa najkasnijim `valid_from` ≤ datum (Task 5), pa red iz 2026. ostaje otvoren i 2027. ga zamjenjuje bez zatvaranja.

| key | value | unit | valid_from | izvor (`source_label` + `source_url`) | needs_source |
|---|---|---|---|---|---|
| system_loss | 0.14 | fraction | 2026-01-01 | PVGIS / SPEC §6.3 | false |
| albedo | 0.2 | fraction | 2026-01-01 | Open-Meteo Satellite (pretpostavka GTI) / SPEC §5.1 | false |
| faiman_u0 | 25.0 | W/m²K | 2026-01-01 | pvlib `temperature.faiman` | false |
| faiman_u1 | 6.84 | W·s/m³K | 2026-01-01 | pvlib `temperature.faiman` | false |
| gamma_pdc | -0.0029 | 1/°C | 2026-01-01 | [Trina Vertex S+ NEG9R.28, TSM_DE_2026_A](https://www-cdn.trinasolar.com/wwwstorage/sites/8/260227_Datasheet_Vertex-S_NEG9R.28_DE_2026_A_web.pdf) | false |
| usable_factor | 0.70 | fraction | 2026-01-01 | [NREL/TP-6A20-65298, Tabela 1 (0,70; isti za kose krovove jer Voltis računa na cijeloj površini vode, sa ivicama i preprekama)](https://docs.nlr.gov/docs/fy16osti/65298.pdf) | false |
| panel_wp_per_m2 | 225 | Wp/m² | 2026-01-01 | [Trina Vertex S+ NEG9R.28, TSM_DE_2026_A (450 Wp / 1,998 m²)](https://www-cdn.trinasolar.com/wwwstorage/sites/8/260227_Datasheet_Vertex-S_NEG9R.28_DE_2026_A_web.pdf) | false |
| assumed_building_height | 6.0 | m | 2026-01-01 | [Pretpostavka P+1 = 2 × `floor_height`; MONSTAT 55/2025 (posredno)](https://www.monstat.org/uploads/files/popis%202021/saopstenja/RELEASE_DWELLINGS%202023_IV.pdf) | true |
| floor_height | 3.0 | m | 2026-01-01 | [Pretpostavka; najviše 3,5 m po Pravilniku od 2.6.2026, tač. 15.6.2](https://www.sluzbenilist.me/propisi/394711/download) | false |
| default_tilt_sloped | 30 | ° | 2026-01-01 | SPEC §6.1 | false |
| neighbor_radius | 150 | m | 2026-01-01 | SPEC §6.2 | false |
| price_per_kwp | 1300 | EUR/kWp | 2026-01-01 | [Emanuel Gruppe, 5 kW na mreži, cijena sa PDV-om (donja granica)](https://emanuel-gruppe.me/solarni-paneli/ugradnja-za-kuce/) | false |
| energy_price_vt | 0.052424 | EUR/kWh | 2026-01-01 | [EPCG cjenovnik 2026, Tabela 1, Osnovni model](https://www.epcg.com/cijene) | false |
| energy_price_nt | 0.026212 | EUR/kWh | 2026-01-01 | [EPCG cjenovnik 2026, Tabela 1, Osnovni model](https://www.epcg.com/cijene) | false |
| network_fee_vt | 0.039178 | EUR/kWh | 2026-01-01 | [REGAGEN, CEDIS privremene cijene 2026, tač. 3e](https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf) | false |
| network_fee_vt | 0.034534 | EUR/kWh | 2027-01-01 | [REGAGEN Odluka 26/2902-22, tač. 7e](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| network_fee_vt | 0.034084 | EUR/kWh | 2028-01-01 | [REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| network_fee_nt | 0.019589 | EUR/kWh | 2026-01-01 | [REGAGEN, CEDIS privremene cijene 2026, tač. 3e](https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf) | false |
| network_fee_nt | 0.017267 | EUR/kWh | 2027-01-01 | [REGAGEN Odluka 26/2902-22, tač. 7e](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| network_fee_nt | 0.017042 | EUR/kWh | 2028-01-01 | [REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| network_losses_fee_vt | 0.019130 | EUR/kWh | 2026-01-01 | [REGAGEN, CEDIS privremene cijene 2026, tač. 5d](https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf) | false |
| network_losses_fee_vt | 0.016123 | EUR/kWh | 2027-01-01 | [REGAGEN Odluka 26/2902-22, tač. 9d](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| network_losses_fee_vt | 0.015856 | EUR/kWh | 2028-01-01 | [REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| network_losses_fee_nt | 0.009565 | EUR/kWh | 2026-01-01 | [REGAGEN, CEDIS privremene cijene 2026, tač. 5d](https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf) | false |
| network_losses_fee_nt | 0.008062 | EUR/kWh | 2027-01-01 | [REGAGEN Odluka 26/2902-22, tač. 9d](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| network_losses_fee_nt | 0.007928 | EUR/kWh | 2028-01-01 | [REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| oie_fee | 0.00473 | EUR/kWh | 2026-01-01 | [EPCG cjenovnik 2026, Tabela 2, OIE2](https://www.epcg.com/_next/static/media/table_2.4bd8a554.png) | false |
| discount_rate_a | 0.38 | fraction | 2026-01-01 | [EPCG, Zlatni tim 2026 — odluka EPCG važi do 31.12.2026; za 2027. nije objavljena](https://www.epcg.com/zlatni-tim) | false |
| discount_rate_b | 0.215 | fraction | 2026-01-01 | [EPCG saopštenje 09.02.2026 (Portal RTPV) — odluka EPCG važi do 31.12.2026; za 2027. nije objavljena](https://tvpljevlja.me/2026/02/09/epcg-popusti-na-racune-za-elektricnu-energiju-za-uredne-platise/) | false |
| nt_share_sunday | 0.142857 | fraction | 2026-01-01 | SPEC §8 (1/7) | false |
| net_billing_discount | 0.05 | fraction | 2026-01-01 | [Zakon OIE (82/24), čl. 69 st. 5 — samo neto obračun](https://regagen.co.me/wp-content/uploads/2025/01/20250131_Zakon-o-koriscenju-energije-iz-obnovljivih-izvora.pdf) | false |
| simplified_max_kw | 16 | kW | 2026-01-01 | [Zakon OIE (82/24), čl. 62 st. 4 i čl. 66 st. 1 t. 1](https://regagen.co.me/wp-content/uploads/2025/01/20250131_Zakon-o-koriscenju-energije-iz-obnovljivih-izvora.pdf) | false |
| prosumer_max_kw | 50 | kW | 2026-01-01 | [Zakon OIE (82/24), čl. 66 st. 1 t. 2 — gornja granica neto obračuna; iznad je komercijalna šema, van obima Voltisa](https://regagen.co.me/wp-content/uploads/2025/01/20250131_Zakon-o-koriscenju-energije-iz-obnovljivih-izvora.pdf) | false |
| emission_factor_ifi | 0.739 | kg/kWh | 2026-01-01 | [IFI v3.2 (UNFCCC), CM intermitentna, Montenegro](https://unfccc.int/sites/default/files/resource/Harmonized_IFI_Default_Grid_Factors_2021_v3.2_0.xlsx) | false |
| consumption_nt_share | 0.36 | fraction | 2026-01-01 | [REGAGEN Odluka CEDIS 2024–2025, Tabela 11 (0,4 kV, dvotarifno)](https://regagen.co.me/wp-content/uploads/2023/11/2023.11.28_CEDIS_Odluka-RDP-i-cijene-za-2024.-i-2025-1.pdf) | false |
| fixed_fee_monthly_le_8kw | 0.6916 | EUR/mj | 2026-01-01 | [REGAGEN, CEDIS privremene cijene 2026, tač. 4](https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf) | false |
| fixed_fee_monthly_le_8kw | 0.5817 | EUR/mj | 2027-01-01 | [REGAGEN Odluka 26/2902-22, tač. 8a](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| fixed_fee_monthly_le_8kw | 0.5482 | EUR/mj | 2028-01-01 | [REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| fixed_fee_monthly_le_16kw | 1.3832 | EUR/mj | 2026-01-01 | [REGAGEN, CEDIS privremene cijene 2026, tač. 4](https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf) | false |
| fixed_fee_monthly_le_16kw | 1.1633 | EUR/mj | 2027-01-01 | [REGAGEN Odluka 26/2902-22, tač. 8b](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| fixed_fee_monthly_le_16kw | 1.0963 | EUR/mj | 2028-01-01 | [REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| fixed_fee_monthly_le_34_5kw | 2.9824 | EUR/mj | 2026-01-01 | [REGAGEN, CEDIS privremene cijene 2026, tač. 4](https://regagen.co.me/wp-content/uploads/2025/11/2025.11.21_CEDIS_Privremene-cijene-2026.pdf) | false |
| fixed_fee_monthly_le_34_5kw | 2.5085 | EUR/mj | 2027-01-01 | [REGAGEN Odluka 26/2902-22, tač. 8c](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| fixed_fee_monthly_le_34_5kw | 2.3639 | EUR/mj | 2028-01-01 | [REGAGEN Odluka 26/2902-22, cijene za 2028. (tač. 16–18)](https://regagen.co.me/wp-content/uploads/2026/12/2026.11.30_CEDIS_RDP_-Odluka.pdf) | false |
| oie_free_kwh_month | 300 | kWh/mj | 2026-01-01 | [Uredba o naknadi za OIE, Sl. list CG 29/19, čl. 4 — prvih 300 kWh mjesečno bez naknade](https://regagen.co.me/wp-content/uploads/2021/12/20210325_Uredba_o_naknadi_za_podsticanje_proizvodnje_elektricne_energije_iz_obnovljivih_izvora_i_visokoefikasne_kogeneracije.pdf) | false |
| discount_max_kwh_period | 500 | kWh | 2026-01-01 | [EPCG, Zlatni tim 2026 — popust samo za mjesec do 500 kWh; odluka važi do 31.12.2026, za 2027. nije objavljena](https://www.epcg.com/zlatni-tim) | false |
| vat_rate | 0.21 | fraction | 2026-01-01 | [Zakon o PDV, prečišćeni tekst do 12/2026, čl. 24](https://www.gov.me/en/documents/734c0a71-0f52-4e02-9407-f48a47673839) | false |
| calibration_min_days | 14 | days | 2026-01-01 | SPEC §6.5 | false |
| calibration_max_days | 30 | days | 2026-01-01 | SPEC §6.5 | false |
| calibration_k_min | 0.6 | – | 2026-01-01 | SPEC §6.5 | false |
| calibration_k_max | 1.1 | – | 2026-01-01 | SPEC §6.5 | false |
| cedis_decision_days | 30 | days | 2026-01-01 | [Zakon OIE (82/24), čl. 62 st. 6](https://regagen.co.me/wp-content/uploads/2025/01/20250131_Zakon-o-koriscenju-energije-iz-obnovljivih-izvora.pdf) | false |
| orientation_yield_optimum | 1411 | kWh/kWp | 2026-01-01 | SPEC §6.1 (PVGIS 5.3, centar Podgorice, 26.11.2026) | false |
| orientation_yield_south_30 | 1402 | kWh/kWp | 2026-01-01 | SPEC §6.1 | false |
| orientation_yield_southeast_30 | 1325 | kWh/kWp | 2026-01-01 | SPEC §6.1 | false |
| orientation_yield_southwest_30 | 1314 | kWh/kWp | 2026-01-01 | SPEC §6.1 | false |
| orientation_yield_east_30 | 1123 | kWh/kWp | 2026-01-01 | SPEC §6.1 | false |
| orientation_yield_west_30 | 1109 | kWh/kWp | 2026-01-01 | SPEC §6.1 | false |
| orientation_yield_north_30 | 767 | kWh/kWp | 2026-01-01 | SPEC §6.1 | false |
| orientation_yield_flat_0 | 1185 | kWh/kWp | 2026-01-01 | SPEC §6.1 | false |

  Ukupno 46 ključeva i 60 redova (mrežni kapacitet, gubici i fiksni dio imaju po red za 2026, 2027. i 2028). Ključevi sa jednim redom imaju `valid_from` 2026-01-01 (konvencija seed-a); stvarni početak važenja (npr. Uredba 29/19 od 1.6.2019, Zakon OIE od 31.8.2024) stoji u oznaci izvora. Oznaka izvora je tekst iz uglastih zagrada (`source_label`), URL je `source_url`; za stavke „SPEC §x" `source_url = docs/SPEC.md`, za pvlib i PVGIS URL-ovi iz SPEC §21. `needs_source = true` ima samo `assumed_building_height` (pretpostavka bez crnogorskog izvora). `emission_factor_ifi` 0,739 zamjenjuje 0,83 (IFI v2.0 iz 2019, zastarjelo) i odluku tima od 4.12.2026. Prag od 16 kW (`simplified_max_kw`) se poredi sa kWp sistema (odluka P6; plan `rules`).
- Za showcase krov seed upisuje i jedan red u `assessments` iz `real-data.json` (`kwp` 3.9, `kwh_year` 4994, `kwh_month` iz `pvgis.kwh_month`, `specific_yield` 1280.4, `inputs` = `example_inputs` u obliku `AssessRequest`, `horizon`, `rules_fired`, `economics` sa CO₂ po parametru `emission_factor_ifi`, `in_montenegro` true, `source_version` `pvgis-5.3 (seed)`), da landing i Moj krov imaju stvarnu procjenu prije toka `pvgis-assess`.
- Demo korisnik (`config('voltis.demo_email')`) i 8 krovova: 7 iz dizajn speca §9 (OSM way ID-evi) + krov 2090/144 kao `is_showcase` (iz `real-data.json`). Za svaki krov u `demo_roofs.geojson` stoje `properties`: `label`, `roof_type`, `tilt_deg`, `aspect_deg`, `kwp`, `connection_kw` (11), `phases` (3), `building_type`. `kwp` je demo unos: 10 za ravne javne zgrade, 5 za kuće, 3,9 za showcase.

- [ ] **Step 1: Pribavi podatke (jednom, sa mreže, van testova)**
  - Granica: `https://nominatim.openstreetmap.org/lookup?osm_ids=R53296&format=geojson&polygon_geojson=1` (User-Agent iz `NOMINATIM_USER_AGENT`) → `database/seeders/data/montenegro-border.geojson`.
  - 7 obrisa: Overpass `way(id:51497832,28538070,491572867,564418097,1543279396,232476358,585652844); out geom;` → GeoJSON poligoni.
  - Horizont terena za svih 7 OSM krovova: PVGIS `printhorizon` jednom po krovu, pretvoren sa `Horizon::fromPvgisProfile` (Task 5) i upisan u `properties.horizon36`; showcase koristi `horizon.terrain_36_from_north_cw` iz `real-data.json`. Seed upisuje to u `roofs.horizon_json`.
  - Za 6 kosih/ravnih OSM krovova izračunaj `aspect_deg` jednom (najduža stranica obrisa = sljeme; voda bliža jugu; ravni krov = 0) i upiši u `properties` uz `"aspect_source": "precomputed"`. Showcase: `aspect_deg = 55` (metoda iz SPEC §6.1, isto kao `RoofFactory::showcase()`; `aspect_deg_pvgis: 54` iz `real-data.json` se ne koristi — odluka N6).
- [ ] **Step 2: Napiši test koji pada** (`SeedersTest`, `$this->seed()`):
  - broj redova u `parameters` = 60, a broj različitih ključeva = 46 (tabela gore); `Parameters::value('system_loss') === 0.14`; `Parameters::get('network_fee_vt', CarbonImmutable::parse('2026-12-04'))->value === 0.039178`, na `2027-01-03` → 0.034534, na `2028-06-01` → 0.034084; `Parameters::get('energy_price_vt', CarbonImmutable::parse('2028-06-01'))->value === 0.052424` (red iz 2026. ostaje otvoren); `needs_source` je `true` samo za `assumed_building_height`;
  - tačno 8 krovova demo korisnika i tačno jedan `is_showcase`, sa `area_m2` 159,93 ± 2 %;
  - svih 8 krovova je unutar `montenegro_border` (`ST_Contains`); tačke Dubrovnik (42.6507, 18.0944), Skadar (42.0683, 19.5126) i Trebinje (42.7114, 18.3442) nijesu;
  - `grid_cell` svakog krova = `GridCell::forPoint` njegovog centroida;
  - `horizon_json` svakog krova je niz od tačno 36 brojeva; za showcase prvi element je 3,8.
- [ ] **Step 3: Pokreni — FAIL**
- [ ] **Step 4: Implementiraj seed-ove** (seed ne ide na mrežu; čita samo fajlove)
- [ ] **Step 5: Pokreni — PASS**; `php artisan migrate:fresh --seed` na lokalnoj bazi bez greške
- [ ] **Step 6: Commit** — `feat(foundation): parameters, Montenegro border and demo roofs seeders`

---

### Task 7: Ugovori servisa, DTO-ovi i prazne implementacije

**Files:**
- Create: `app/Contracts/*.php` (interfejsi), `app/Contracts/Data/*.php` (readonly DTO)
- Create: prazne implementacije u `app/Services/<Modul>/*.php` (tijela bacaju `NotImplemented`)
- Create: `app/Providers/VoltisServiceProvider.php` (+ registracija u `bootstrap/providers.php`)
- Test: `tests/Feature/Foundation/ContainerTest.php`

**Interfaces (Produces) — potpisi koje tokovi implementiraju, ne mijenjaju:**

| Interfejs (`App\Contracts`) | Metode | Implementacija (vlasnik toka) |
|---|---|---|
| `PvgisClient` | `pvcalc(PvcalcRequest $r): PvcalcResult`; `horizon(float $lat, float $lng): array` (36); `optimalAngles(float $lat, float $lng): OptimalAngles`; `tmy(float $lat, float $lng): array` (list<WeatherHour>) | `Services/Sources/Pvgis/HttpPvgisClient` (pvgis-assess) |
| `OpenMeteoClient` | `forecast(array $cells): array` (cell ⇒ list<WeatherHour>, `past_days=1`, `forecast_days=2`); `satellite(string $cell, CarbonImmutable $from, CarbonImmutable $to): array` (list<RadiationHour>) | `Services/Sources/OpenMeteo/HttpOpenMeteoClient` (series) |
| `NominatimClient` | `search(string $query): array` (list<GeocodeCandidate>) | `Services/Sources/Nominatim/HttpNominatimClient` (geocode-sources) |
| `EmapaClient` | `buildingAt(float $lat, float $lng): ?EmapaBuilding`; `parcelAt(float $lat, float $lng): ?EmapaParcel` — `null` pri svakom ne-200 | `Services/Sources/Emapa/HttpEmapaClient` (emapa) |
| `PvEngineClient` | `simulate(SimulateRequest $r): array` (roofId ⇒ list<{ts, kwh}>); `validate(ValidateRequest $r): ValidateResult` | `Services/Sources/PvEngine/HttpPvEngineClient` (series) |
| `RoofGeometry` | `analyze(array $polygon, string $roofType, ?float $roofDirectionDeg): RoofAnalysis` | `Services/Roof/PostgisRoofGeometry` (roof-geometry) |
| `HorizonBuilder` | `build(float $lat, float $lng, float $roofHeightM, ?string $excludeBuildingKey): HorizonResult` — `excludeBuildingKey` = `'overture:<id>'` \| `'emapa:<id>'` \| `null`; `roofHeightM <= 0` znači nepoznato → `buildings36 = null`; susjedi samo iz baze (`buildings`, `buildings_emapa`), bez poziva eMape | `Services/Roof/CombinedHorizonBuilder` (roof-geometry) |
| `ExpertSystem` | `evaluate(RuleInput $in): Recommendation` | `Services/Rules/ForwardChainingExpertSystem` (rules) |
| `SavingsCalculator` | `calculate(EconomicsInput $in): Economics` | `Services/Economics/NetMeteringSavingsCalculator` (economics) |
| `Co2Calculator` | `calculate(float $kwhYear): Co2Result` | `Services/Economics/EmissionFactorCo2Calculator` (economics) |
| `ConsumptionConverter` | `toAnnualKwh(Consumption $c, float $connectionKw): ?float` (`null` dok potrebne tarife nemaju vrijednost; `connectionKw` bira stepen fiksne naknade) | `Services/Economics/TariffConsumptionConverter` (economics) |
| `BuildingRepository` | `at(float $lat, float $lng): ?BuildingAt` (redosljed §5.3 dizajn speca) | `Services/Buildings/PostgisBuildingRepository` (buildings-import) |
| `Geocoder` | `search(string $query): array` (list<GeocodeCandidate>; addresses → streets → Nominatim) | `Services/Geocoding/LocalFirstGeocoder` (geocode-sources) |
| `AssessmentService` | `assess(AssessInput $in): Assessment` (model); `refreshStale(): int` (osvježi procjene starije od 30 dana, vrati broj) | `Services/Assessment/PvgisAssessmentService` (pvgis-assess) |
| `SeriesFetcher` | `run(): FetchReport` | `Services/Series/CellSeriesFetcher` (series) |
| `Calibrator` | `calibrate(Roof $roof): ?Calibration` (model) | `Services/Monitoring/RatioCalibrator` (monitoring-api) |

DTO-ovi (`App\Contracts\Data`, `final readonly class`, polja u ovom redu):
- `PvcalcRequest(float $lat, float $lng, float $tiltDeg, float $aspectDeg, float $kwp, float $lossPct, ?array $horizon36)`; `PvcalcResult(float $kwhYear, array $kwhMonth, float $specificYield, CarbonImmutable $fetchedAt, string $sourceVersion)`; `OptimalAngles(float $tiltDeg, float $aspectDeg, float $specificYield)`
- `WeatherHour(CarbonImmutable $ts, float $ghi, float $dni, float $dhi, float $tempC, float $windMs)`; `RadiationHour(CarbonImmutable $ts, float $ghi, float $dni, float $dhi)` — `ts` je kraj sata u UTC (Open-Meteo konvencija), pa je trenutak zračenja `ts − 30 min`. Za PVGIS TMY (`PvgisClient::tmy`) važi `ts = time(UTC) + irradiance_time_offset h + 30 min`, da `ts − 30 min` pogodi trenutak PVGIS zračenja.
- `GeocodeCandidate(string $label, float $lat, float $lng, string $source)` (`emapa`|`nominatim`)
- `EmapaBuilding(int $id, string $parcelNo, string $cadastralMunicipality, string $municipality, float $areaM2, ?float $heightM, ?string $roofCode, array $geometry)`; `EmapaParcel(int $id, string $parcelNo, string $cadastralMunicipality, string $municipality, array $geometry)` — `geometry` je GeoJSON u 4326
- `SimulateRequest(array $roofs, array $series, array $model)` — oblik kao pv-engine §6.4 + `model: {albedo, faiman_u0, faiman_u1}`; `ValidateRequest(array $roof, array $tmy, float $pvgisKwhYear, array $model)`; `ValidateResult(float $engineKwhYear, float $pvgisKwhYear, float $diffPct)`
- `RoofAnalysis(float $areaM2, float $aspectDeg, string $aspectSource, ?float $ridgeBearingDeg, float $centroidLat, float $centroidLng, bool $inMontenegro)` — `aspectSource`: `roof_direction`|`oriented_envelope`|`flat_default`|`emapa`|`user`
- `HorizonResult(array $terrain36, ?array $buildings36, array $combined36, string $hash, array $sourceKeys = [])` — `sourceKeys` su ključevi izvora korišćenih za horizont (npr. `pvgis`, `overture`, `emapa`, `param:assumed_building_height`, `param:floor_height`), za FR-14
- `RuleInput(float $annualConsumptionKwh, float $specificYield, ?float $maxRoofKwp, float $connectionKw, int $phases, float $aspectDeg, string $buildingType, bool $inMontenegro, bool $hasDiscount, ?float $kwpOverride = null)` — `kwpOverride` = `overrides.kwp` (snaga koju je korisnik izabrao; R9 se provjerava nad njom); `RuleResult(string $id, ?bool $fired, string $title, string $explanation, string $basis)`; `Recommendation(?float $kwp, string $regime, bool $packEligible, array $rules, array $warnings)` — `regime`: `net_metering`|`net_billing`|`out_of_scope`
- `Consumption(string $kind, ?float $value, ?array $values)` — `kind`: `kwh_year`|`bill_monthly_eur`|`kwh_monthly`
- `EconomicsInput(float $kwp, float $kwhYear, array $kwhMonth, float $annualConsumptionKwh, bool $hasDiscount, ?float $pricePerKwpOverride, ?array $consumptionKwhMonth = null)` — `consumptionKwhMonth` = 12 mjesečnih potrošnji kad ih je korisnik unio (`consumption.kind = kwh_monthly`), inače `null` (ušteda tada uzima `annualConsumptionKwh / 12`; odluka P4); `Economics(?float $investment, ?float $savingsYear, ?float $paybackYears, array $breakdown, array $sourceKeys)`; `Co2Result(?float $ifi, ?float $gridLow, ?float $gridHigh)`
- `BuildingAt(string $source, array $geometry, ?float $areaM2, ?float $heightM, ?int $numFloors, ?string $roofShape, ?string $roofCode, ?float $roofDirectionDeg, ?array $parcel, ?string $buildingId, ?int $emapaId, ?string $buildingClass = null)` — `source`: `emapa`|`overture`; `buildingClass` = Overture `class` (SPEC §7, stambena zgrada)
- `AssessInput(?string $buildingId, ?int $emapaBuildingId, ?array $polygon, string $roofType, ?float $tiltDeg, ?float $aspectDeg, Consumption $consumption, float $connectionKw, int $phases, bool $hasDiscount, string $buildingType, array $overrides)`
- `FetchReport(int $cells, int $roofs, int $hoursWritten, array $failedCells, CarbonImmutable $finishedAt)`

- [ ] **Step 1: Napiši test koji pada** — `ContainerTest`: (a) za svaki interfejs iz tabele `app(<Interfejs>::class)` je instanca navedene klase; (b) provjera da prazna implementacija baca `NotImplemented` je **dataset sa po jednim redom po interfejsu**, sa komentarom `// tok: <ime>` u redu — tok koji implementira servis briše samo svoj red (kao skidanje `skip`-a).
- [ ] **Step 2: Pokreni — FAIL**
- [ ] **Step 3: Napiši interfejse, DTO-ove, prazne klase i `VoltisServiceProvider`** (vezivanje `bind`; `Parameters` kao `singleton`). U istom provideru definiši rate limitere: `assess` 10/min po IP-u, `geocode` 30/min po IP-u, `buildings` 60/min po IP-u, `magic-link` 5/min po emailu + IP-u, `showcase` 60/min po IP-u.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(foundation): service contracts, DTOs and placeholder implementations`

---

### Task 8: Poslovi i raspored

**Files:**
- Create: `app/Jobs/{FetchHourlySeries,RecalibrateRoofs,RefreshAssessments}.php`
- Modify: `routes/console.php`
- Test: `tests/Feature/Foundation/ScheduleTest.php`

**Interfaces:**
- Produces: `FetchHourlySeries::handle(SeriesFetcher $fetcher): void`, `RecalibrateRoofs::handle(Calibrator $calibrator): void` (tijelo: `Roof::query()->lazyById()->each(fn (Roof $roof) => $calibrator->calibrate($roof))`), `RefreshAssessments::handle(AssessmentService $service): void` (tijelo: `$service->refreshStale()`) — tijela samo pozivaju servis (tokovi popunjavaju servise, ne poslove). Svi `ShouldQueue`, `$tries = 1`, `withoutOverlapping`.

- [ ] **Step 1: Napiši test koji pada** — iz `Schedule` događaja: `FetchHourlySeries` sa izrazom `25 * * * *`, `RecalibrateRoofs` sa `0 3 * * *`, `RefreshAssessments` sedmično (`0 4 * * 1`); vremenska zona `Europe/Podgorica`.
- [ ] **Step 2: Pokreni — FAIL**
- [ ] **Step 3: Implementiraj**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `feat(foundation): jobs and schedule`

---

### Task 9: Rute, prazni kontroleri, JSON primjeri i ugovorni testovi

**Files:**
- Modify: `bootstrap/app.php` (`then:` registruje `routes/api.php` sa `web` middleware-om i prefiksom `api`)
- Create: `routes/api.php` (učitava `routes/api/*.php`), `routes/api/{geocode,buildings,assess,roofs,monitoring,packs,showcase}.php`
- Modify: `routes/web.php` (učitava `routes/web/*.php`); Create: `routes/web/{pages,auth}.php`
- Create: kontroleri iz tabele (svaki vraća `501` sa `{"message": "Nije implementirano"}`)
- Create: `resources/js/fixtures/*.json` (primjeri iz tabele, napravljeni iz `docs/design/data/real-data.json`)
- Create: `tests/Fixtures/sources/*` (kopije iz `docs/design/data/raw/` + `nominatim_search.json`)
- Create: `tests/Support/Contract.php` (helper), `tests/Support/ShowcaseSeries.php` (satni redovi showcase krova za ugovorne testove `monitoring-api`), `tests/Feature/Contract/*Test.php`

**Interfaces (Produces):**

| Metod i putanja | Ime rute | Kontroler (`App\Http\Controllers\…`) | Middleware | Primjer (`resources/js/fixtures/`) | Tok |
|---|---|---|---|---|---|
| GET /api/geocode | api.geocode | `Api\Geocode\GeocodeController` | throttle:geocode | `geocode.json` | geocode-sources |
| GET /api/parameters | api.parameters | `Api\Sources\ParametersController` | – | `parameters.json` | geocode-sources |
| GET /api/buildings/at | api.buildings.at | `Api\Buildings\BuildingAtController` | throttle:buildings | `buildings-at.emapa.json`, `buildings-at.overture.json` | buildings-import |
| POST /api/assess | api.assess | `Api\Assessment\AssessController` | throttle:assess | `assess.request.json`, `assess.json` | pvgis-assess |
| GET /api/assessments/{assessment} | api.assessments.show | `Api\Assessment\ShowAssessmentController` | – | `assess.json` | pvgis-assess |
| GET /api/assessments/{assessment}/pack | api.assessments.pack | `Api\Assessment\AssessmentPackController` | – | `pack.json` | pvgis-assess |
| POST /api/roofs | api.roofs.store | `Api\Roofs\RoofController@store` | auth | `roof.request.json` (`{assessment_id}`), `roof.json` | auth-roofs |
| GET /api/roofs/{roof} | api.roofs.show | `Api\Roofs\RoofController@show` | auth | `roof.json` | auth-roofs |
| DELETE /api/roofs/{roof} | api.roofs.destroy | `Api\Roofs\RoofController@destroy` | auth | – (204) | auth-roofs |
| GET /api/roofs | api.roofs.index | `Api\Roofs\RoofController@index` | auth | `roofs.json` | auth-roofs |
| DELETE /api/account | api.account.destroy | `Api\Account\AccountController` | auth | – (204) | auth-roofs |
| GET /api/roofs/{roof}/forecast | api.roofs.forecast | `Api\Monitoring\ForecastController` | auth | `forecast.json` | monitoring-api |
| GET /api/roofs/{roof}/daily | api.roofs.daily | `Api\Monitoring\DailyController` | auth | `daily.json` | monitoring-api |
| POST /api/roofs/{roof}/production | api.roofs.production | `Api\Monitoring\ProductionController` | auth | `production-preview.json` | monitoring-api |
| GET /api/packs | api.packs.index | `Api\Packs\DocumentPackController@index` | auth | `packs.json` | cedis-pack |
| POST /api/packs | api.packs.store | `Api\Packs\DocumentPackController@store` | auth | `pack-record.json` | cedis-pack |
| PATCH /api/packs/{pack} | api.packs.update | `Api\Packs\DocumentPackController@update` | auth | `pack-record.json` | cedis-pack |
| GET /api/public/showcase | api.public.showcase | `Api\Landing\ShowcaseController` | throttle:showcase | `showcase.json` | landing |
| POST /auth/magic-link | auth.magic-link | `Auth\MagicLinkController@store` | throttle:magic-link, guest | `magic-link.json` | auth-roofs |
| GET /auth/consume/{token} | auth.consume | `Auth\MagicLinkController@consume` | guest | redirect `/moj-krov` | auth-roofs |
| POST /auth/logout | auth.logout | `Auth\LogoutController` | auth | redirect `/` | auth-roofs |

Fajl rute za svaku API rutu: `routes/api/geocode.php` — `api.geocode`, `api.parameters`; `routes/api/buildings.php` — `api.buildings.at`; `routes/api/assess.php` — `api.assess`, `api.assessments.show`, `api.assessments.pack`; `routes/api/roofs.php` — `api.roofs.store|show|destroy|index`, `api.account.destroy`; `routes/api/monitoring.php` — `api.roofs.forecast|daily|production`; `routes/api/packs.php` — `api.packs.*`; `routes/api/showcase.php` — `api.public.showcase`; `routes/web/auth.php` — `auth.*`. Fajl ruta pripada toku iz kolone „Tok“.

Inertia stranice (`routes/web/pages.php`; komponenta stranice pripada toku):

| URL | Ime | Komponenta (`resources/js/pages/…`) | Tok |
|---|---|---|---|
| / | home | `landing/index` | landing |
| /mapa | map | `map/index` | map |
| /procjena | assess.details | `assess/details` | assess-ui |
| /procjena/{assessment} | assess.result | `assess/result` | assess-ui |
| /prijava | login | `auth/login` | auth-roofs |
| /moj-krov | roofs.index | `monitoring/index` | monitoring-ui |
| /moj-krov/{roof} | roofs.show | `monitoring/show` | monitoring-ui |
| /moj-krov/{roof}/unos | roofs.production | `monitoring/production` | monitoring-ui |
| /dokumentacija/{assessment} | pack | `pack/index` | cedis-pack |
| /izvori | sources | `sources/index` | geocode-sources |

Stranice dobijaju samo parametre rute kao props; podatke uzimaju preko API klijenta (Task 10). `/moj-krov*` traže prijavu (redirect na `/prijava`).

Ugovorni helper: klasa `Tests\Support\Contract` (PSR-4 `Tests\`) sa `assertMatches(TestResponse $response, string $fixture): void`, i globalna funkcija `expectMatchesContract(TestResponse $response, string $fixture): void` u `tests/Pest.php` koja je poziva. Pravila: rekurzivno poredi ključeve i tipove; `int`/`float` su isti tip „broj"; `null` u primjeru dozvoljava bilo šta; `null` u odgovoru prolazi samo gdje je u primjeru `null`; rječnici sa dinamičkim ključevima (`sources`, `step_status`, `dates`) porede samo oblik vrijednosti, ne skup ključeva — **svaka** vrijednost u odgovoru mora odgovarati obliku **bar jedne** vrijednosti tog rječnika u primjeru (isto pravilo kao za nizove; odluka N18); prazan niz u odgovoru prolazi; **svaki** element niza u odgovoru mora odgovarati obliku **bar jednog** elementa niza u primjeru (zato primjer, kad niz u stvarnom ishodu ima i elemente sa `null` poljima, sadrži i takav element; `parameters.json` ih poslije seed-a P1 nema — svaki parametar ima vrijednost i URL izvora).

- [ ] **Step 1: Snimi izvore za testove** — kopiraj `docs/design/data/raw/{pvgis_roof,pvgis_horizon,om_forecast,om_satellite,emapa_objekti_at,emapa_parcele_at}.json` u `tests/Fixtures/sources/`; jedan poziv Nominatim-a (`/search?q=Aerodromska+22+Podgorica&format=jsonv2&countrycodes=me&limit=5`, User-Agent iz config-a) → `tests/Fixtures/sources/nominatim_search.json`. Za `emapa_parcele_at.json` zamoli Petra (`hc send`) da u konzoli emapa.me pokrene `copy(JSON.stringify(await (await fetch('/api/parcele/at?layer=parcele&lng=19.27727&lat=42.43223')).json()))` i zalijepi rezultat; dok ne stigne, fajl ne pravi.
- [ ] **Step 2: Napravi JSON primjere** — `roof.request.json`, `roof.json`, `roofs.json`, `magic-link.json` tačno po Prilogu A plana `2026-12-04-tok-auth-roofs.md`, s tim da `calibration` u `roof.json` ima samo `{k: Sourced<number|null>, computed_at}`; `forecast.json`, `daily.json`, `production-preview.json` i `ProductionRequest` tačno po planu `2026-12-04-tok-monitoring-api.md` (puni blok `calibration` živi samo u `daily.json`); `pack-record.json`, `packs.json` i TS tipovi `PackRecord`, `PacksResponse`, `PackStepKey`, `PackStoreRequest`, `PackUpdateRequest` (`step_status` i `dates` uvijek za svih 7 koraka) tačno po planu `2026-12-04-tok-cedis-pack.md`; `assess.json` sa poljima `stale: boolean`, `fetched_at` (UTC) i `inputs` (= tačno `AssessRequest`, isto što i `assessments.inputs`) i oblikom `economics.breakdown` (uključujući `valid_on` i `items.vat`) tačno po planu `2026-12-04-tok-economics.md` i `pack.json` tačno po planu `2026-12-04-tok-pvgis-assess.md`; `showcase.json` i `ShowcaseResponse` tačno po planu `2026-12-04-tok-landing.md` (i priprema stanja za njegov ugovorni test kako je tamo propisana); `geocode.json` (`{candidates: [{label, lat, lng, source}], sources: {emapa: SourceInfo}}`) i `parameters.json` (`{parameters: [{key, value, unit, valid_from, valid_to, source: SourceInfo}]}`, važeći danas, sortirano po `key`) po planu `2026-12-04-tok-geocode-sources.md`; `buildings-at.emapa.json` i `buildings-at.overture.json` (geometrija uvijek `Polygon`) po planu `2026-12-04-tok-buildings-import.md`; ostale iz `real-data.json` (krov 2090/144, 3,9 kWp, 4.994 kWh, `monitoring.daily`, `hourly_today_tomorrow`, nepotvrđene vrijednosti kao `null` + `needs_source`). Vrijednosti u primjerima su **stvarni ishod** za krov 2090/144 (nepotvrđeni parametri → `null`, ključ CO₂ `param:emission_factor_ifi`, `sources` rječnici sa punim `SourceInfo` vrijednostima); `assess.json` i `pack.json` se prave po primjerima iz plana `pvgis-assess` (ne po dizajn specu §6.2), sa `recommendation.variants: []`; `roof.json`/`roofs.json` imaju `forecast_fetched_at` i `satellite_fetched_at` `null`; `geocode.json` ima `sources` sa ključem `emapa` kao u planu `geocode-sources`; `showcase.json` ima stvarne ključeve `sources` koje landing odgovor nosi.
- `assess.request.json` je tačno: `{"building_id": null, "emapa_building_id": 173393, "polygon": {"type": "Polygon", "coordinates": [<outline_lonlat iz real-data.json, 7 decimala>]}, "roof_type": "gable", "tilt_deg": null, "aspect_deg": null, "consumption": {"kind": "kwh_year", "value": 5000, "values": null}, "connection_kw": 11, "phases": 3, "has_discount": false, "building_type": "house", "overrides": {"kwp": null, "price_per_kwp": null, "usable_factor": null, "panel_wp_per_m2": null}}` (korisnik nije dirao nagib ni stranu krova).
- [ ] **Step 3: Napiši testove koji padaju** — po jedan za svaki API red tabele u `tests/Feature/Contract/`, svaki sa `->skip('tok: <tok>')`; pripremu podataka za ugovorni test uzmi iz plana toka koji je vlasnik rute kad je tamo propisana (npr. geocode upisuje adresu `Podgorica, Aerodromska 22` preko `Geo::point`, `source = emapa`, bez HTTP-a; parameters pokreće `ParametersSeeder`; POST /api/roofs prvo pravi procjenu) Pripreme koje propisuje Faza A (tokovi samo skidaju `skip`):
  - `monitoring-api` (forecast, daily, production): `$this->travelTo('2026-12-04T09:45:49Z')`, `ParametersSeeder`, korisnik + `Roof::factory()->showcase()->for($user)`, `actingAs($user)`, satni redovi iz `real-data.json` preko helpera `Tests\Support\ShowcaseSeries::seed(Roof $roof)` (Faza A ga pravi; postavlja i `forecast_fetched_at` i `satellite_fetched_at` na `2026-12-04T09:45:49Z`); production šalje tijelo `resources/js/fixtures/production.request.json` (`{csv: …}`; CSV tekst iz plana `monitoring-api`, Task 6 — 13 redova i zaglavlje; konstante `DESIGN_CSV` nema, odluka N9).
  - `buildings-import` (`api.buildings.at`): dva testa — (a) `MontenegroBorderSeeder` + `Http::fake(['emapa.me/api/parcele/at?layer=objekti*' => Http::response(<tests/Fixtures/sources/emapa_objekti_at.json>), 'emapa.me/api/parcele/at?layer=parcele*' => Http::response(<tests/Fixtures/sources/emapa_parcele_at.json>)])` (parcela 570345), GET na 42.43223/19.27727 → `buildings-at.emapa.json`; (b) `EmapaClient` zamijenjen mock-om koji vraća `null` + Overture zgrada iz factory-ja koja sadrži tačku → `buildings-at.overture.json`.
  - `auth-roofs` (`api.roofs.*`, `api.account.destroy`): `Queue::fake()`, `actingAs` vlasnika, `Assessment::factory()->showcase()` za POST (tijelo `{assessment_id}`), za show/index krov vlasnika `$roof = Roof::factory()->showcase()->for($user)->create()` sa procjenom `Assessment::factory()->showcase()->create(['roof_id' => $roof->id])` (ne `for()` — odluka N4); za destroy i `api.account.destroy` običan krov `Roof::factory()->for($user)` (showcase krov i demo nalog se ne brišu — 403).
  - `pvgis-assess` (`api.assess`): `ParametersSeeder`, `MontenegroBorderSeeder`, red `buildings_emapa` 173393 iz `emapa_objekti_at.json` (preko `Geo::fromWebMercatorGeoJson`), `Http::fake` za `re.jrc.ec.europa.eu/api/v5_3/printhorizon*` → `pvgis_horizon.json` i `…/PVcalc*` → `pvgis_roof.json`; tijelo `assess.request.json`. `api.assessments.show` i `.pack`: `Assessment::factory()->showcase()` + red `buildings_emapa` 173393 iz `emapa_objekti_at.json` (parcela, K.O., opština za `pack.json`).
  Kontrolni testovi: `it('rejects unauthenticated roof access')` (`GET /api/roofs/1` bez prijave → 401) i `it('serves every Inertia page')` (svaki javni URL iz tabele stranica → 200 sa ispravnom komponentom; zaštićeni → redirect na `/prijava`).
- [ ] **Step 4: Pokreni — kontrolni testovi FAIL**
- [ ] **Step 5: Implementiraj rute, kontrolere (501), stranice-ljušture**
- [ ] **Step 6: Pokreni — kontrolni PASS, ostali SKIPPED**; `php artisan route:list --path=api` pokazuje sve redove tabele
- [ ] **Step 7: Commit** — `feat(foundation): routes, controller placeholders, contract fixtures and tests`

---

### Task 10: Izgled aplikacije, tipovi, API klijent i store-ovi

**Files:**
- Modify: `resources/css/app.css` (tokeni iz `docs/design/tokens.json` u `@theme`; shadcn varijable mapirane na semantičke tokene)
- Modify: `resources/js/app.tsx` (layout po stranici)
- Create: `resources/js/layouts/{app-layout,landing-layout}.tsx`, `resources/js/components/{app-header,app-footer,source-badge,chat-panel}.tsx`
- Create: `resources/js/lib/{api,format}.ts`
- Create: `resources/js/types/contracts.ts`, `resources/js/stores/{map,assessment,chat}.ts`
- Create: `resources/js/pages/**` (ljušture iz tabele stranica u Task 9)
- Test: `resources/js/components/source-badge.test.tsx`, `resources/js/lib/{api,format}.test.ts`, `resources/js/fixtures/fixtures.test.ts`

**Interfaces (Produces):**
- `types/contracts.ts`: `Sourced<T> = { value: T; unit?: string; src: string }`, `SourceInfo = { label: string; url: string | null; date: string | null; needs_source: boolean }`, i tip za svaki primjer iz Task 9 (`AssessRequest`, `AssessResponse`, `BuildingAtResponse`, `GeocodeResponse`, `ParametersResponse`, `RoofResponse`, `RoofsResponse`, `ForecastResponse`, `DailyResponse`, `ProductionPreviewResponse`, `ProductionRequest`, `RoofStoreRequest`, `PackResponse`, `PacksResponse`, `PackStepKey`, `PackStepStatus`, `PackStoreRequest`, `PackUpdateRequest`, `PackRecord`, `ShowcaseResponse`, `MagicLinkResponse`).
- `lib/api.ts`: `apiGet<T>(path: string, params?: Record<string, string | number>): Promise<T>`, `apiPost<T>(path: string, body: unknown): Promise<T>`, `apiPatch<T>`, `apiDelete(path): Promise<void>`; šalje `X-XSRF-TOKEN` iz kolačića `XSRF-TOKEN` i `Accept: application/json`; ne-2xx baca `class ApiError extends Error { constructor(public status: number, message: string, public errors: Record<string, string[]> = {}) }` (`errors` iz 422 tijela, inače `{}`); kad je `import.meta.env.VITE_USE_FIXTURES === 'true'`, vraća primjer iz `fixtures/` po tabeli šablona putanja (`/api/roofs/:roof/forecast` → `forecast.json`, `/api/assessments/:assessment` → `assess.json`, …; parametri putanje se poklapaju bilo kojom vrijednošću).
- `lib/format.ts`: `formatNumber(value: number, decimals = 0): string` (`sr-Latn-ME`), `formatKwh`, `formatEur`, `formatDate(iso: string): string` (`d.M.yyyy.`, npr. „4.12.2026.“, `Europe/Podgorica`) i `formatDayMonth(iso: string): string` („3.12.“) — format bez razmaka, kao u dizajnu.
- `components/source-badge.tsx`: `<SourceBadge src: string; sources: Record<string, SourceInfo> />` — ikonica sa popoverom (naziv, link, datum); `needs_source` → oznaka „nepotvrđeno" (izgled iz `docs/design/export/ds-komponente.png`).
- `components/chat-panel.tsx`: `<ChatPanel variant: 'hero' | 'sidebar' />` — prazna ljuštura (tok `chat` je popunjava).
- Store-ovi (zustand):
  - `useMapStore`: `selection: { kind: 'building'; building: BuildingAtResponse } | { kind: 'drawn'; polygon: GeoJSON.Polygon } | null`, `aspectDeg: number | null` (samo stranu krova koju je korisnik **izričito** okrenuo ili potvrdio; `null` = računa server), `mode: 'browse' | 'draw'`, `highlightedId: string | null`, akcije `select(building: BuildingAtResponse): void` (postavlja `{kind: 'building'}`, `mode` ostaje), `clear(): void` (briše izbor, `aspectDeg`, vraća `mode` na `'browse'`), `setAspect(deg: number | null): void`, `startDrawing(): void`, `finishDrawing(polygon: GeoJSON.Polygon): void` (postavlja `{kind: 'drawn'}` i `mode: 'browse'`), `flyTo(lng, lat, zoom?)` (registruje je mapa preko `registerFlyTo(fn | null)`; poziv `flyTo` dok mapa nije registrovana pamti se i izvršava pri registraciji; mapa pri gašenju zove `registerFlyTo(null)`), `highlight(id: string | null)` (upisuje `highlightedId`).
  - `useAssessmentStore`: `draft: Partial<AssessRequest>`, `result: AssessResponse | null`, `setDraft(patch: Partial<AssessRequest>): void` (plitko spajanje), `setResult(r: AssessResponse | null): void`, `reset(): void` (briše i `draft` i `result`).
  - `ChatMessage = { id: string; role: 'bot' | 'user'; text: string; widget: { kind: string; data: unknown } | null; replies: { value: string; label: string }[]; chosen: string | null }`.
  - `useChatStore` (persist u `sessionStorage`, ključ `voltis-chat`): `messages: ChatMessage[]`, `step: string` (početno `'start'`), `open: boolean` (početno `false`), `context: Record<string, unknown>`, akcije `push(m: ChatMessage): void`, `setStep(step: string): void`, `setOpen(open: boolean): void`, `setContext(patch: Record<string, unknown>): void` (plitko spajanje), `reset(): void` (vraća sve na početno).
- Polja paketa koja mogu biti prazna (`location`, `parcel_no`, `cadastral_municipality`, `kwh_year`, `installed_kw`) su `Sourced<T | null>`. `AssessResponse.economics` je `… | null` (van Crne Gore). `AssessRequest.emapa_building_id?: number | null` (opciono i nullable; odluka N25). `AssessResponse.recommendation` ima `variants: { side: 'istok' | 'zapad'; aspect_deg: number; kwh_year: Sourced<number> }[]`.
- `resources/js/types/auth.ts`: `User = { id: number; email: string; name: string | null }` (po šemi; bez `email_verified_at`).
- Stranica `/procjena/{assessment}` dobija prop `assessment: string` (UUID), bez vezivanja modela.
- Zaglavlje ima meni korisnika: neprijavljen „Prijava"; prijavljen „Moj krov" i „Odjava" (forma `POST /auth/logout`).
- Layout: zaglavlje i podnožje po `docs/design/export/` (podnožje sa svim atribucijama iz SPEC §18 + eMapa); logo iz `docs/design/logo/`.

- [ ] **Step 1: Napiši testove koji padaju** (vitest):
  - `formatNumber(1280.4) === '1.280'`, `formatNumber(3.9, 1) === '3,9'`, `formatNumber(4994) === '4.994'`;
  - `SourceBadge` sa `needs_source: true` prikazuje tekst „nepotvrđeno"; sa `false` ne prikazuje;
  - `apiPost` šalje `X-XSRF-TOKEN` iz `document.cookie` i baca `ApiError` sa statusom 501 za odgovor 501;
  - `fixtures.test.ts`: svaki primjer se provjerava sa `satisfies Widen<Tip>`, gdje `Widen<T>` duboko proširuje string/number/boolean literale (`T extends string ? string : …`, rekurzivno kroz nizove i objekte) — JSON uvoz u TS-u ne zadržava literale; tačan oblik drži Pest helper.
- [ ] **Step 2: Pokreni — FAIL** (`npm run test`)
- [ ] **Step 3: Implementiraj** (tokeni tačno iz `tokens.json`; imena CSS varijabli = imena tokena)
- [ ] **Step 4: Provjeri** — `npm run test`, `npm run types:check`, `npm run build` prolaze; stranica `/` na https://voltis.test se otvara sa zaglavljem i podnožjem u fontovima iz dizajna
- [ ] **Step 5: Commit** — `feat(foundation): app shell, design tokens, api client, stores`

---

### Task 11: Kostur pv-engine-a

**Files:**
- Create: `pv-engine/pyproject.toml`, `pv-engine/uv.lock`, `pv-engine/pv_engine/{__init__,main,schemas}.py`
- Create: `pv-engine/tests/{test_api.py,fixtures/simulate_request.json}`

**Interfaces (Produces):**
- `GET /health` → `{"status": "ok"}`.
- `POST /simulate`, `POST /validate` → 501 dok tok `pv-engine` ne implementira.
- Pydantic (`schemas.py`): `ModelParams(albedo: float 0..1, faiman_u0: float > 0, faiman_u1: float >= 0)`; `RoofIn(id: str, cell: str, lat: float, lon: float, tilt: float 0..90, aspect: float −180..180 uključivo, kwp: float > 0, gamma_pdc: float, loss: float 0..1, horizon: list[float] tačno 36)`; `WeatherHourIn(ts: datetime sa bilo kojim pomakom, normalizuje se u UTC, ghi, dni, dhi: float >= 0, temp: float, wind: float >= 0)`; `SimulateRequest(model: ModelParams, roofs: list[RoofIn], series: dict[str, list[WeatherHourIn]])`; `HourKwh(ts: datetime, kwh: float)`; `RoofResult(roof_id: str, hours: list[HourKwh])`; `SimulateResponse(results: list[RoofResult])`; `ValidateRequest(model: ModelParams, roof: RoofIn, tmy: list[WeatherHourIn], pvgis_kwh_year: float)`; `ValidateResponse(engine_kwh_year, pvgis_kwh_year, diff_pct: float)`.
- `simulate_request.json`: krov 2090/144 (`aspect` 54, `tilt` 30, `kwp` 3.9, horizont iz `real-data.json`) + 48 sati iz `tests/Fixtures/sources/om_forecast.json`.

- [ ] **Step 1: Napiši testove koji padaju** — `test_health`; `test_rejects_horizon_with_35_values` (422); `test_accepts_simulate_fixture_shape` (`SimulateRequest.model_validate_json` nad fixture-om ne baca).
- [ ] **Step 2: Pokreni — FAIL** (`cd pv-engine && uv run pytest`)
- [ ] **Step 3: Implementiraj** (`uv init --app`, zavisnosti `fastapi uvicorn pydantic pvlib pandas numpy`, dev `pytest httpx`)
- [ ] **Step 4: Pokreni — PASS**; `php artisan dev` podigne `pv-engine` i `curl http://127.0.0.1:8001/health` vrati `{"status":"ok"}`
- [ ] **Step 5: Commit** — `feat(pv-engine): service skeleton and request schemas`

---

### Task 12: Završna provjera Faze A

**Files:** – (samo provjera)

- [ ] **Step 1:** `php artisan migrate:fresh --seed` bez greške.
- [ ] **Step 2:** `php artisan test --compact` — sve PASS ili SKIPPED (skip samo sa razlogom `tok: …`).
- [ ] **Step 3:** `vendor/bin/pint --dirty --format agent`, `vendor/bin/phpstan analyse` — bez grešaka.
- [ ] **Step 4:** `npm run types:check`, `npm run test`, `npm run build` — prolaze.
- [ ] **Step 5:** `cd pv-engine && uv run pytest` — prolazi.
- [ ] **Step 6:** `.github/workflows/tests.yml`: servis `postgis/postgis` (Postgres 18), kreiranje `voltis_testing` sa ekstenzijama `postgis` i `pg_trgm`, `.env.testing` iz `.env.example`; CI mora proći na `main`-u.
- [ ] **Step 7:** `git tag faza-a` i javi orkestratoru da talas 1 može da krene.
