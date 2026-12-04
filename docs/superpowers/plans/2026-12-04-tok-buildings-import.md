# Tok `buildings-import` — Overture zgrade, `GET /api/buildings/at` i `buildings.pmtiles` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Uvesti Overture zgrade za **cijelu Crnu Goru** (okvir `IMPORT_BBOX` = `18.43,41.85,20.36,43.56`, sječeno granicom `montenegro_border`) u tabelu `buildings` (sa statistikom u izvještaju), implementirati `PostgisBuildingRepository` i `GET /api/buildings/at` po redosljedu eMapa → Overture → 404, i napraviti `public/tiles/buildings.pmtiles` sa svojstvima `id`, `render_height`, `height_known`, `potential`.

**Architecture:** DuckDB (`scripts/overture_import.sql`) jednom snima Overture zgrade za okvir u lokalni GeoParquet; `scripts/load_buildings.sh` ga pretvara u NDJSON i predaje komandi `voltis:load-buildings` (`OvertureBuildingLoader`, upsert u `buildings` samo za zgrade koje sijeku `montenegro_border`), pa `voltis:buildings-report` piše statistiku u `docs/reports/`. `PostgisBuildingRepository::at()` pita `EmapaClient` (ugovor; implementira tok `emapa`), lijeno upisuje `buildings_emapa`/`parcels`, a inače traži Overture zgradu sa `ST_Contains`; kontroler samo validira i serijalizuje (`BuildingAtPayload`). `scripts/build_pmtiles.sh` poziva `voltis:export-building-tiles` (`BuildingTileExporter`: visina za 3D, potencijal = PVGIS optimum ćelije × faktor orijentacije iz obrisa) i tippecanoe.

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, PostgreSQL 18 + PostGIS (`ST_Contains`, `ST_MakeValid`, `ST_OrientedEnvelope`), DuckDB CLI (`spatial`, `httpfs`), tippecanoe (izlaz `.pmtiles`), bash.

**Spec:** `docs/SPEC.md` (§5 red „Overture", §5.3, §6.1, §6.2, §9, §10, §11 `BuildPotentialTiles`, §12.2, §18, §20.3, §20.7) i `docs/superpowers/specs/2026-12-04-voltis-design.md` (§1 tačka 2 i 4, §5.2, §5.3, §6.1, §6.3, §10, §11). Ugovori: `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` (Task 3 šema `buildings`, `buildings_emapa`, `parcels`, `grid_cells`; Task 4 `Geo`; Task 5 `GridCell`, `Aspect`, `Parameters`, `Sources`; Task 6 parametri i granica; Task 7 `BuildingRepository`, `BuildingAt`, `EmapaClient`, `EmapaBuilding`, `EmapaParcel`, `PvgisClient`, `OptimalAngles`; Task 9 ruta `api.buildings.at`, primjeri `buildings-at.*.json`, `expectMatchesContract`). Podaci: `docs/design/data/real-data.json` (krov 2090/144), `docs/design/prototypes/map.html` (izgled potencijala), `docs/design/export/mapa-*.png`, `stanje-zgrada-nije-nadjena-*.png`, `scripts/emapa_browser/console-snippet.js` (okviri 8 područja eMape). Pregled: `docs/superpowers/plans/review/2026-12-04-odluke.md` i `…-nalazi.md` (M19, B6, MINOR).

## Odluke orkestratora (zahtjevi za izmjenu ugovora — riješeno)

Ovaj plan nema otvorenih zahtjeva. Prihvaćeno (4.12.2026) i upisano u `README.md` i plan Faze A:

1. **Ugovor pločica.** `public/tiles/` je u vlasništvu ovog toka. Fajl `public/tiles/buildings.pmtiles` je **van gita** (Faza A: `/public/tiles/*.pmtiles` u `.gitignore`); pravi ga `scripts/build_pmtiles.sh` na svakoj mašini (lokalno, u worktree-ju toka `map`, na serveru poslije `scripts/load_buildings.sh`). Servira se statički sa istog domena na `/tiles/buildings.pmtiles` (HTTP range — Herd/nginx); jedan sloj `buildings`, zoom 14–16 (MapLibre preko 16 uvećava), poligoni u 4326; svojstva `id` (string, Overture GERS), `render_height` (broj, m; **izostaje** kad visina nije poznata ni pretpostavljena), `height_known` (bool), `potential` (cijeli broj, kWh/kWp godišnje; **izostaje** kad nema PVGIS optimuma ćelije). Poslije spajanja `pvgis-assess` orkestrator ponovo pokreće `scripts/build_pmtiles.sh`.
2. **Parametri orijentacije** u `ParametersSeeder` (`unit = kWh/kWp`, SPEC §6.1, `needs_source = false`): `orientation_yield_optimum` 1411, `orientation_yield_south_30` 1402, `orientation_yield_southeast_30` 1325, `orientation_yield_southwest_30` 1314, `orientation_yield_east_30` 1123, `orientation_yield_west_30` 1109, `orientation_yield_north_30` 767, `orientation_yield_flat_0` 1185. Ovaj tok koristi prvih sedam (`flat_0` je horizontalni panel; ravan krov ovdje ide na nosače pod optimalnim nagibom, faktor 1).
3. **Oblik `GET /api/buildings/at`.** `BuildingAt` ima posljednji parametar `?string $buildingClass = null`; `BuildingAtResponse` i primjeri `resources/js/fixtures/buildings-at.{emapa,overture}.json` su tačno ovakvi (Faza A ih pravi po ovom planu):

   ```ts
   type BuildingAtResponse = {
     source: 'emapa' | 'overture';
     building_id: string | null;          // Overture GERS id; null za eMapa
     emapa_id: number | null;
     building_class: string | null;       // Overture `class`; null za eMapa
     geometry: GeoJSON.Polygon;           // uvijek Polygon (dio zgrade na kliknutoj tački)
     area_m2: Sourced<number> | null;     // unit 'm²'; src 'emapa' | 'voltis'
     height_m: Sourced<number> | null;    // unit 'm'; src 'emapa' | 'overture'
     num_floors: Sourced<number> | null;  // src 'overture'
     roof_shape: string | null;           // Overture `roof_shape`
     roof_code: string | null;            // eMapa `hs`
     roof_direction_deg: Sourced<number> | null; // unit '°'; src 'overture' (pravac sljemena)
     parcel: { id: number | null; parcel_no: string; cadastral_municipality: string; municipality: string } | null;
     sources: Record<string, SourceInfo>;
   };
   // 404: { "message": "Ovdje nema ucrtane zgrade." }
   ```

   `buildings-at.emapa.json` = krov 2090/144 iz `real-data.json`: `source: "emapa"`, `building_id: null`, `emapa_id: 173393`, `building_class: null`, `geometry` = `roof.outline_lonlat` kao `Polygon`, `area_m2 {159.93, "m²", "emapa"}`, `height_m {12, "m", "emapa"}`, `num_floors: null`, `roof_shape: null`, `roof_code: "g"`, `roof_direction_deg: null`, `parcel {null, "2090/144", "PODGORICA III", "Podgorica"}`, `sources: {"emapa": …}`. Katastarska opština je **tačno kako je vraća eMapa** (`PODGORICA III`, velika slova; `real-data.json` ima „Podgorica III"): API je ne preformatira, a prikaz je posao UI tokova. `buildings-at.overture.json` ima **sva** polja popunjena (`building_class`, `height_m`, `num_floors`, `roof_shape`, `roof_direction_deg` ne-`null`; `area_m2.src = "voltis"`; `parcel: null`; `sources` sa `overture` i `voltis`). Jedini niz u ovim primjerima je `geometry.coordinates` (samo brojevi), pa pravilo helpera „svaki element niza u odgovoru odgovara bar jednom elementu primjera" ne traži dodatne elemente. Ako primjeri u worktree-ju ipak imaju druge ključeve, Task 1 Step 3 to otkriva i tok staje.

4. **`ContainerTest`:** provjera `NotImplemented` u `tests/Feature/Foundation/ContainerTest.php` je dataset sa po jednim redom po interfejsu i komentarom `// tok: <ime>`; ovaj tok u Task 9 briše samo red `BuildingRepository` (`// tok: buildings-import`).
5. **Obuhvat uvoza (M19, pregled 4.12.).** Uvoz za cijelu Crnu Goru: `IMPORT_BBOX=18.43,41.85,20.36,43.56`, a u `buildings` ulaze samo zgrade koje sijeku `montenegro_border`. Ako je `public/tiles/buildings.pmtiles` veći od 150 MB, uvoz samo za 8 područja eMape (okviri iz `scripts/emapa_browser/console-snippet.js`), kao više okvira u `IMPORT_BBOX`. Format `IMPORT_BBOX` je jedan ili više okvira `xmin,ymin,xmax,ymax` odvojenih sa `;`; čita se **samo** preko `App\Support\ImportBbox::boxes()` / `::contains()` (Faza A) — ovaj tok ga ne parsira sam (bash skripta dobija normalizovane okvire iz `ImportBbox::boxes()`).
6. **Ugovorni testovi `api.buildings.at` (B6).** Pripremu oba testa propisuje i piše Faza A Task 9: (a) `MontenegroBorderSeeder` + `Http::fake(['emapa.me/*' => emapa_objekti_at.json])`, GET 42.43223/19.27727 → `buildings-at.emapa.json`; (b) `EmapaClient` mock → `null` + Overture zgrada koja sadrži tačku → `buildings-at.overture.json`. Ovaj tok samo skida `skip`; `skip` se **ne vraća** (test (a) ide kroz stvarni `HttpEmapaClient`, pa traži spojen tok `emapa` — vidi Task 9 Step 7).

## Odluke ovog plana

- **eMapa samo za tačke u Crnoj Gori.** Tačka van `montenegro_border` ne ide na eMapu (čuvamo obećanih ≤ 1 zahtjev/s za klikove van zemlje); prazna tabela granice = „ne znamo" → pita se eMapa.
- **`parcelAt` samo kad eMapa vrati objekat.** `EmapaClient` vraća `null` i za „nema" i za 403, a svaki zahtjev čeka lock od 1 s; drugi poziv bi u očekivanom slučaju (Cloudflare 403 sa servera) dodao ~1 s svakom kliku. Broj parcele, K.O. i opština već stižu iz `objekti`; `parcelAt` dodaje `id` i obris parcele (`parcels`). Kad `parcelAt` vrati `null`, `parcel` se puni iz polja objekta sa `id: null`.
- **`geometry` je uvijek GeoJSON `Polygon`** (kao `roofs.geom` i `polygon` u `POST /api/assess`): iz (Multi)Polygon-a se uzima dio koji sadrži tačku, inače najveći. Overture preklapanja: bira se **najmanja** zgrada koja sadrži tačku, pa manji `id`.
- **Površina Overture zgrade** = naša računica u UTM 34N nad vraćenim dijelom (`src: voltis`); eMapa površina je katastarska `Površina` (`src: emapa`).
- **Uvoz:** `is_underground` zgrade se ne uvoze; geometrija ide kroz `ST_Multi(ST_CollectionExtract(ST_MakeValid(…), 3))`; prsten sa < 4 tačke se preskače; `height`/`num_floors` ≤ 0 i `roof_direction` van [0, 360) → `null`. Ponovni uvoz radi upsert po `id` i **ne briše** zgrade kojih nema u novom izdanju (FK `roofs.building_id`).
- **Granica pri uvozu:** okvir CG hvata i dijelove Hrvatske, BiH, Srbije, Kosova i Albanije (npr. Skadar). Zgrada ulazi samo ako `ST_Intersects` sa `montenegro_border` (zgrada na samoj granici ulazi cijela, obris se ne siječe). Prazna `montenegro_border` → komanda odbija uvoz (za uvoz „ne znamo" nije prihvatljivo, za razliku od klika). Filter radi PostGIS nad već popravljenom geometrijom (privremena tabela po komadu), pa leptir-poligon ne baca GEOS grešku u `ST_Intersects`.
- **PVGIS u izvozu pločica, na nivou cijele CG** (~hiljade ćelija sa zgradama): `NotImplemented` → odmah se prestaje pitati PVGIS do kraja pokretanja; 3 uzastopna `SourceUnavailable` → isto (inače bi pad PVGIS-a značio hiljade timeout-a). Ćelije bez optimuma idu u jedno zbirno upozorenje, ne red po ćeliji.
- **Potencijal u pločicama:** optimum ćelije 0,025° (`grid_cells.optimal_specific_yield`, lijeno preko `PvgisClient::optimalAngles` u centru ćelije) × faktor: ravan krov (`roof_shape = 'flat'`) = 1 (nosači, jug, optimalan nagib — SPEC §6.1 t. 3); inače sljeme = `roof_direction`, ako ga nema duža stranica `ST_OrientedEnvelope` (SPEC §6.1 t. 2), pa bolja od dvije vode po linearnoj interpolaciji tabele iz odluke 2 (nagib 30°). Ovo je isti metod kao `RoofGeometry`, ali jednim upitom za sve zgrade; tačan azimut daje tek klik. PVGIS nedostupan (u talasu 1 `PvgisClient` još baca `NotImplemented`) → ćelija bez potencijala, ostalo se izvozi; poslije spajanja `pvgis-assess` orkestrator ponovo pokreće `scripts/build_pmtiles.sh`.
- **`render_height`** = `height`, inače `num_floors × floor_height`, inače `assumed_building_height`; dok je `assumed_building_height` `null` (SPEC §20.3), svojstvo izostaje — ništa se ne izmišlja. `height_known` = postoji `height` ili `num_floors`.
- **Validacija u kontroleru** (`$request->validate`), jer `app/Http/Requests/Buildings/` nije u vlasništvu toka.
- **Izvještaj** po izdanju: `docs/reports/overture-buildings-<release>.md`.

## Dopuna orkestratora (4.12.)

- `OrientationFactor` (`forAspect`, `forRidge`) prelazi u Fazu A kao `App\Support\OrientationFactor`, tačno po opisu i testovima iz ovog plana (dijeli ga i `pvgis-assess`). Ovaj tok ga **ne pravi** i ne piše `OrientationFactorTest`; samo ga koristi iz `App\Support`.

## Global Constraints

- Mijenjaš **samo** `scripts/overture_import.sql`, `scripts/load_buildings.sh`, `scripts/build_pmtiles.sh`, `docs/reports/`, `app/Services/Buildings/`, `app/Http/Controllers/Api/Buildings/`, `routes/api/buildings.php`, `app/Console/Commands/Buildings/`, `tests/Feature/Buildings/`, `public/tiles/` (samo `.gitkeep` u gitu; `.pmtiles` je van gita), i u Task 9 još samo: skidaš `->skip('tok: buildings-import')` sa svojih ugovornih testova i brišeš red `// tok: buildings-import` iz dataseta u `tests/Feature/Foundation/ContainerTest.php`. Sve ostalo Faze A samo čitaš; potrebna izmjena → `hc send t151`.
- Redosljed (dizajn spec §5.3): „1. `EmapaClient` → `objekti` (i `parcele`) … upsert u `buildings_emapa` (i `parcels`), odgovor sa `source: "emapa"` … 2. Inače Overture `buildings` (`ST_Contains`) → `source: "overture"` … 3. Inače 404." Odgovor „uvijek nosi `source` (`emapa` ili `overture`) i polja koja taj izvor ima (ostala su `null`)" (§6.3).
- `EmapaClient` „vraća `null` … pri svakom ne-200"; „Agent ovo **ne pokušava zaobići**". Ovaj tok zove eMapu samo kroz `EmapaClient`, samo iz `/api/buildings/at`, nikad u petlji, uvozu ni izvozu pločica: „3D mapa i indikativni potencijal koriste **samo** Overture (`buildings.pmtiles`); eMapa se ne miješa u pločice."
- `EmapaBuilding`/`EmapaParcel::$geometry` je „GeoJSON u 4326" → upis preko `Geo::fromGeoJson`, **nikad** `fromWebMercatorGeoJson`. Geometrija u bazi je uvijek SRID 4326; površine u UTM 34N (`EPSG:32634`).
- Overture: `s3://overturemaps-us-west-2/release/<OVERTURE_RELEASE>/theme=buildings/type=building/*`, `hive_partitioning = 1`, `s3_region = 'us-west-2'`; kolone `id, class, height, num_floors, roof_shape, roof_direction, sources[1].dataset AS source, geometry`; okvir `IMPORT_BBOX` = jedan ili više `xmin,ymin,xmax,ymax` odvojenih sa `;` (`config('voltis.import_bbox')`; Faza A podrazumijevano `19.18,42.38,19.32,42.52`, ovaj tok u `.env` postavlja cijelu CG `18.43,41.85,20.36,43.56`), čitan **samo** preko `ImportBbox::boxes(): list<array{xmin: float, ymin: float, xmax: float, ymax: float}>` (Faza A Task 5).
- Statistika: „ukupno zgrada, koliko ih ima `height`, koliko `num_floors`, `roof_shape`, `roof_direction`, i iz kog su izvora (OSM ili ML). Ide u izvještaj."
- Pločice: „`fill-extrusion` po `render_height`: `height`, inače `num_floors × 3 m`, inače pretpostavljena visina u **bljeđoj** boji (`height_known = false`)"; `3 m` = parametar `floor_height`, pretpostavljena = `assumed_building_height`.
- „Nema konstanti u kodu" (`floor_height`, `assumed_building_height`, `orientation_yield_*` iz `parameters`); „Nema izmišljenih vrijednosti" (nepoznato izostaje, nikad 0).
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()`); `EmapaClient` i `PvgisClient` se u testovima mijenjaju mock-om; nijedan test ne čita `storage/app/overture/` niti piše u `docs/reports/` i `public/tiles/` (privremeni folder).
- Skripte primaju samo vrijednosti operatera iz config-a/argumenta, provjerene regex-om prije zamjene u SQL; PHP kod nikad ne poziva shell (dizajn spec §11).
- Kod i komentari na engleskom; poruke komandi, API-ja i izvještaj na crnogorskom (ijekavica); brojevi u izvještaju `sr-Latn-ME` (12.345; 25,0 %).
- PHPStan prolazi (array shape u PHPDoc-u); vrijednosti iz `real` kolona testovi porede sa `toEqualWithDelta`.

## Review Focus

1. **Dupla transformacija eMapa obrisa** — DTO je već u 4326; `fromWebMercatorGeoJson` bi zgradu odnio u Gvinejski zaliv, a klik bi i dalje „radio". Očekivano: `buildings_emapa` red za 173393 ima površinu 159,93 m² ± 2 % i centroid 42,43226 / 19,27724. → test u Task 5.
2. **Višedijelna ili preklopljena Overture zgrada na kliku** — odgovor mora biti `Polygon` kliknutog dijela (MultiPolygon bi slomio ugovor i `POST /api/assess`), a kod preklapanja uvijek ista, najmanja zgrada. → testovi u Task 5.
3. **Klik van Crne Gore, u dvorište ili na vodu** — bez zahtjeva prema eMapi van granice, 404 sa „Ovdje nema ucrtane zgrade." umjesto 500; neispravan `lat`/`lng` → 422, ne 500. → testovi u Task 5 i 6.
4. **Neispravne Overture geometrije** (leptir-poligon iz ML obrisa, prsten od 3 tačke, geometrija kao JSON string iz DuckDB-a) — uvoz ne puca, red se popravi ili preskoči sa brojem linije, a `ST_Contains` kasnije ne baca GEOS grešku. → testovi u Task 2.
5. **Nepoznata visina ili potencijal** (PVGIS pao ili još nije implementiran, `assumed_building_height = null`) — svojstvo izostaje, ostale zgrade i ćelije se izvoze; nikad `potential: 0` ni izmišljena visina; pad PVGIS-a ne pravi hiljade poziva. → testovi u Task 7 i 8.
6. **Zgrade van Crne Gore u okviru uvoza** (Skadar, pogranični dijelovi BiH, Srbije, Kosova) — ne ulaze u `buildings` ni u pločice; prazna granica zaustavlja uvoz. → test u Task 2, provjera u Task 9.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera, bez commita)

- [ ] **Step 1: Grana i osnova** — `git branch --show-current` → `stream/buildings-import`; `git merge-base --is-ancestor faza-a HEAD && echo ok` → `ok`.
- [ ] **Step 2: Baze i alati** — `grep -E '^DB_DATABASE=' .env .env.testing` → baza toka i njena `_testing`; `duckdb --version` i `tippecanoe --version` rade (instalirala ih je Faza A); `duckdb -c "LOAD spatial; LOAD httpfs;"` bez greške (proširenja već instalirana; ako nisu, jednom `duckdb -c "INSTALL spatial; INSTALL httpfs;"` — preuzima sa mreže, ručni korak); `php artisan tinker --execute 'dump(App\Support\ImportBbox::boxes());'` → bar jedan okvir (Faza A podrazumijevano `19.18,42.38,19.32,42.52`; cijelu CG postavlja Task 9).
- [ ] **Step 3: Ugovori Faze A postoje** — `ls app/Support/ImportBbox.php app/Contracts/{BuildingRepository,EmapaClient,PvgisClient}.php app/Contracts/Data/{BuildingAt,EmapaBuilding,EmapaParcel,OptimalAngles}.php app/Services/Buildings/PostgisBuildingRepository.php app/Http/Controllers/Api/Buildings/BuildingAtController.php routes/api/buildings.php resources/js/fixtures/buildings-at.{emapa,overture}.json` — svi postoje. `php artisan route:list --name=api.buildings.at` → `GET api/buildings/at` sa `throttle:buildings`. `grep -rn "function expectMatchesContract" tests/` → postoji. Ključevi oba primjera i `BuildingAtResponse` u `resources/js/types/contracts.ts` su tačno oni iz odluke 3, a `BuildingAt` ima `buildingClass` — ako ne, idi na Step 5.
- [ ] **Step 4: Testovi Faze A** — `php artisan test --compact` → sve PASS ili SKIPPED. Zabilježi `grep -rn "tok: buildings-import" tests/` (dva ugovorna testa za `api.buildings.at` u `tests/Feature/Contract/` i tačno jedan red `BuildingRepository` u `ContainerTest`); oba ugovorna testa već imaju pripremu iz odluke 6 (test (a): `MontenegroBorderSeeder` i `Http::fake` za `emapa.me/*`; test (b): mock `EmapaClient` → `null` i upisana Overture zgrada) — ako nemaju, Step 5 (tok ne piše pripremu). Zabilježi da li je `emapa` već u `main`-u: `git grep -c NotImplemented main -- app/Services/Sources/Emapa/HttpEmapaClient.php` → bez izlaza znači spojen (treba za Task 9 Step 7). Zabilježi da li `parameters` ima ključeve `orientation_yield_*` (`php artisan tinker --execute 'echo DB::table("parameters")->where("key", "like", "orientation_yield_%")->count();'` → `8`).
- [ ] **Step 5: Ako bilo šta ne važi** — `hc send t151 "tok buildings-import: okruženje nije spremno — <šta tačno>"` i stani.

---

### Task 2: Učitavanje Overture NDJSON-a u `buildings` (`voltis:load-buildings`)

**Files:**
- Create: `app/Services/Buildings/OvertureBuildingLoader.php`, `app/Services/Buildings/BuildingLoadReport.php`, `app/Services/Buildings/MissingBorder.php`
- Create: `app/Console/Commands/Buildings/LoadBuildingsCommand.php` (`php artisan make:command Buildings/LoadBuildingsCommand --command=voltis:load-buildings --no-interaction`)
- Create: `tests/Feature/Buildings/BuildingFixtures.php`, `tests/Feature/Buildings/LoadBuildingsCommandTest.php`

**Interfaces:**
- Consumes: `Geo::fromGeoJson(array $geometry): Expression`, `Geo::areaM2(string $column = 'geom')` (Faza A Task 4); `MontenegroBorderSeeder` (Faza A Task 6).
- Produces:
  - `OvertureBuildingLoader::load(string $path): BuildingLoadReport`; prazna `montenegro_border` → baca `App\Services\Buildings\MissingBorder` (`RuntimeException`) prije čitanja fajla.
  - `final readonly class BuildingLoadReport(int $loaded, int $outsideBorder, array $skipped)` — `loaded` = upisano/ažurirano u `buildings`; `outsideBorder` = ispravne zgrade koje ne sijeku granicu; `skipped` je `list<string>` oblika `"<ime fajla>:<broj linije> <razlog>"`.
  - Komanda `voltis:load-buildings {path : NDJSON iz scripts/load_buildings.sh}`.
  - `Tests\Feature\Buildings\BuildingFixtures` (statičke, koriste ih i Task 3, 5–8): `showcaseOutline(): array` (`roof.outline_lonlat` iz `docs/design/data/real-data.json`), `polygon(array $ring): array`, `rectangle(float $west, float $south, float $east, float $north): array` (zatvoren `Polygon`), `insertOverture(string $id, array $geometry, array $attributes = []): void` (upis u `buildings`; podrazumijevano sve osobine `null`, `source = 'OpenStreetMap'`, `imported_at = now()`; `geom` preko `Geo::multi(Geo::fromGeoJson(...))`), `parameter(string $key, ?float $value, ?string $unit = null): void` (red u `parameters`, `valid_from = 2026-01-01`, `source_label = 'test'`, `needs_source = false`), `orientationParameters(): void` (osam redova `orientation_yield_*` iz odluke 2).

Ponašanje (`OvertureBuildingLoader`):
- Čita liniju po liniju (`fopen`/`fgets`). Linija je objekat `{id, class, height, num_floors, roof_shape, roof_direction, source, geometry}`; `geometry` je GeoJSON objekat **ili** JSON string sa njim (dekodira se).
- Prazna linija → preskače se bez poruke. Neispravan JSON → `neispravna linija`; nema nepraznog string `id` → `nema id`; geometrija nije `Polygon`/`MultiPolygon` → `neispravna geometrija`; neki spoljni prsten ima < 4 tačke → `neispravna geometrija`.
- `height` i `num_floors` (cijeli broj) > 0, inače `null`; `roof_direction` u [0, 360), inače `null`; prazni stringovi → `null`.
- `geom` = `ST_Multi(ST_CollectionExtract(ST_MakeValid(<Geo::fromGeoJson>), 3))`; `imported_at` = isti trenutak za cijelo pokretanje (`now()` na početku).
- Komadi po 500 redova, dedup po `id` u komadu (posljednji pobjeđuje). Na početku `create temporary table if not exists buildings_load (like buildings including defaults)` i `truncate buildings_load` (privremena tabela sesije, nije migracija). Po komadu: `DB::table('buildings_load')->insert($rows)`; pa `$kept = DB::affectingStatement('insert into buildings (id, geom, class, height, num_floors, roof_shape, roof_direction, source, imported_at) select … from buildings_load l where exists (select 1 from montenegro_border b where ST_Intersects(b.geom, l.geom)) on conflict (id) do update set geom = excluded.geom, class = excluded.class, height = excluded.height, num_floors = excluded.num_floors, roof_shape = excluded.roof_shape, roof_direction = excluded.roof_direction, source = excluded.source, imported_at = excluded.imported_at')`; `outsideBorder += count($rows) - $kept`; `truncate buildings_load`.

Komanda: fajl ne postoji → `components->error("Fajl ne postoji: {$path}")`, `FAILURE`. `MissingBorder` → `components->error('Granica Crne Gore nije učitana — pokreni php artisan db:seed --class=MontenegroBorderSeeder.')`, `FAILURE`. Svaki `skipped` → `components->warn(...)`; na kraju `components->info("Učitano zgrada: {$loaded}, van Crne Gore: {$outsideBorder}, preskočeno: {$count}.")`, `SUCCESS`.

- [ ] **Step 1: Napiši testove koji padaju** — privremeni folder kao u toku `emapa` (`sys_get_temp_dir().'/voltis-overture-'.Str::random(8)`, briše se u `afterEach`), fajl `buildings-test.ndjson`; `$this->freezeTime()`; `$this->seed(MontenegroBorderSeeder::class)`. Linije:
  1. `gers-0001`: `class` `apartments`, `height` 12.5, `num_floors` 4, `roof_shape` `gabled`, `roof_direction` 144.0, `source` `OpenStreetMap`, `geometry` = `BuildingFixtures::polygon(showcaseOutline())`;
  2. `gers-0002`: `MultiPolygon` od `rectangle(19.2800, 42.4400, 19.2804, 42.4401)` i `rectangle(19.2806, 42.4400, 19.2808, 42.4401)`, osobine `null`, `source` `Microsoft ML Buildings`;
  3. `gers-0003`: `geometry` kao **string** (`json_encode(rectangle(19.2810, 42.4400, 19.2812, 42.4402))`), `height` 0, `num_floors` 0, `roof_direction` 400, `source` `Google Open Buildings`;
  4. `gers-0004` (leptir): prsten `[[19.2900,42.4300],[19.2904,42.4304],[19.2904,42.4300],[19.2900,42.4304],[19.2900,42.4300]]`;
  5. `not json`; 6. linija 1 bez `id`; 7. `geometry` `Point`; 8. prsten od 3 tačke; 9. prazna linija;
  10. `gers-0005` (Skadar, u okviru CG, van granice): `rectangle(19.5124, 42.0681, 19.5128, 42.0685)`, `source` `OpenStreetMap`.

  Testovi (`$this->artisan('voltis:load-buildings', ['path' => $file])`):
  - `it('loads Overture buildings')` — izlaz sadrži `Učitano zgrada: 4, van Crne Gore: 1, preskočeno: 4.` i `buildings-test.ndjson:5`, `:6`, `:7`, `:8`; `assertSuccessful()`. `gers-0001`: `class` `apartments`, `height` 12.5, `num_floors` 4, `roof_shape` `gabled`, `roof_direction` 144.0, `source` `OpenStreetMap`, `ST_GeometryType(geom)` `ST_MultiPolygon`, `ST_SRID` 4326, `Geo::areaM2()` 159,93 ± 2 %. `gers-0002`: `ST_NumGeometries(geom)` = 2. `gers-0003`: `height`, `num_floors`, `roof_direction` su `null`. `gers-0005` nije u `buildings`. Svi redovi: `imported_at` jednak zamrznutom `now()`.
  - `it('repairs a self-intersecting outline')` — `gers-0004`: `ST_IsValid(geom)` `true`, `ST_GeometryType` `ST_MultiPolygon`, `ST_Area(geom) > 0`; `select id from buildings where ST_Contains(geom, ST_SetSRID(ST_MakePoint(19.2903, 42.4302), 4326))` (tačka u desnom trouglu) ne baca i vraća `gers-0004`.
  - `it('is idempotent and updates attributes')` — drugo pokretanje nad fajlom u kom `gers-0001` ima `height` 15.0 → i dalje 4 reda, `height` 15.0.
  - `it('fails for a missing file')` — `path` = `$this->dir.'/nema.ndjson'` → izlaz `Fajl ne postoji:`, `assertFailed()`.
  - `it('refuses to load without the Montenegro border')` — `DB::table('montenegro_border')->delete()` → izlaz `Granica Crne Gore nije učitana`, `assertFailed()`, `buildings` prazna.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Buildings/LoadBuildingsCommandTest.php` → `The command "voltis:load-buildings" does not exist.`
- [ ] **Step 3: Implementiraj `BuildingFixtures`, `BuildingLoadReport`, `MissingBorder`, `OvertureBuildingLoader::load` i `LoadBuildingsCommand::handle(OvertureBuildingLoader $loader): int`** po ponašanju iznad.
- [ ] **Step 4: Pokreni — PASS** (5 testova).
- [ ] **Step 5: Commit** — `git add app/Services/Buildings/OvertureBuildingLoader.php app/Services/Buildings/BuildingLoadReport.php app/Services/Buildings/MissingBorder.php app/Console/Commands/Buildings/LoadBuildingsCommand.php tests/Feature/Buildings/BuildingFixtures.php tests/Feature/Buildings/LoadBuildingsCommandTest.php && git commit -m "feat(buildings): load Overture buildings into PostGIS"`

---

### Task 3: Statistika uvoza i izvještaj (`voltis:buildings-report`)

**Files:**
- Create: `app/Services/Buildings/BuildingStatistics.php`
- Create: `app/Console/Commands/Buildings/BuildingsReportCommand.php` (`--command=voltis:buildings-report`)
- Test: `tests/Feature/Buildings/BuildingsReportCommandTest.php`

**Interfaces:**
- Consumes: `BuildingFixtures::insertOverture` (Task 2).
- Produces:
  - `BuildingStatistics::collect(): array{total: int, with_height: int, with_num_floors: int, with_known_height: int, with_roof_shape: int, with_roof_direction: int, by_source: array<string, int>, by_class: array<string, int>}` — `with_known_height` = `height` ili `num_floors`; `null` izvor → `(bez izvora)`, `null` klasa → `(bez klase)`; `by_*` sortirano po broju opadajuće, pa po imenu.
  - `BuildingStatistics::toMarkdown(array $stats, string $release, string $bbox, CarbonImmutable $generatedAt): string` (statička).
  - Komanda `voltis:buildings-report {--release= : Izdanje Overture-a (podrazumijevano config voltis.overture_release)} {--output= : Putanja .md fajla; relativna je u odnosu na korijen projekta}` — uvijek ispiše tabelu (`Stavka | Broj | Udio`), a sa `--output` i upiše Markdown. `<bbox>` = okviri iz `ImportBbox::boxes()`, svaki `"{xmin},{ymin},{xmax},{ymax}"`, spojeni sa `;` (config se ne parsira u komandi).

Markdown (tačno ovim redom; broj `number_format($n, 0, ',', '.')`, udio `number_format($p, 1, ',', '.').' %'`, a kad je `total` 0 udio je `–`):

```markdown
# Overture zgrade — statistika uvoza

- Izdanje: `<release>`
- Okvir (xmin,ymin,xmax,ymax; više okvira odvojeno sa ;): `<bbox>`
- Granica: samo zgrade koje sijeku granicu Crne Gore (`montenegro_border`)
- Napravljeno: <Y-m-d H:i> UTC

| Stavka | Broj | Udio |
|---|---|---|
| Ukupno zgrada | … | … |
| Sa visinom (`height`) | … | … |
| Sa brojem spratova (`num_floors`) | … | … |
| Sa poznatom visinom (`height` ili `num_floors`) | … | … |
| Sa oblikom krova (`roof_shape`) | … | … |
| Sa pravcem krova (`roof_direction`) | … | … |

## Po izvoru

| Izvor | Broj | Udio |
|---|---|---|

## Po klasi

| Klasa | Broj | Udio |
|---|---|---|
```

- [ ] **Step 1: Napiši testove koji padaju** — četiri zgrade preko `insertOverture`: `a` (`height` 10, `num_floors` 3, `roof_shape` `flat`, `class` `apartments`, `OpenStreetMap`), `b` (`num_floors` 2, `roof_direction` 90, `class` `house`, `OpenStreetMap`), `c` (sve `null`, `Microsoft ML Buildings`), `d` (sve `null`, `Google Open Buildings`); obrisi `rectangle`-i koji se ne preklapaju.
  - `it('counts attribute coverage and sources')` — `collect()` je tačno `['total' => 4, 'with_height' => 1, 'with_num_floors' => 2, 'with_known_height' => 2, 'with_roof_shape' => 1, 'with_roof_direction' => 1, 'by_source' => ['OpenStreetMap' => 2, 'Google Open Buildings' => 1, 'Microsoft ML Buildings' => 1], 'by_class' => ['(bez klase)' => 2, 'apartments' => 1, 'house' => 1]]`.
  - `it('writes the import report')` — `config(['voltis.import_bbox' => '18.43,41.85,20.36,43.56'])`; `$this->travelTo(CarbonImmutable::parse('2026-12-05 10:00:00', 'UTC'))`; komanda sa `--release=2026-11-19.0 --output=<tmp>/r.md` → `assertSuccessful()`, izlaz sadrži `Ukupno zgrada`; fajl sadrži redove ``- Izdanje: `2026-11-19.0` ``, ``- Okvir (xmin,ymin,xmax,ymax; više okvira odvojeno sa ;): `18.43,41.85,20.36,43.56` ``, ``- Granica: samo zgrade koje sijeku granicu Crne Gore (`montenegro_border`)``, `- Napravljeno: 2026-12-05 10:00 UTC`, `| Ukupno zgrada | 4 | 100,0 % |`, ``| Sa visinom (`height`) | 1 | 25,0 % |``, ``| Sa poznatom visinom (`height` ili `num_floors`) | 2 | 50,0 % |``, `| OpenStreetMap | 2 | 50,0 % |`, `| (bez klase) | 2 | 50,0 % |`.
  - `it('formats thousands for Montenegrin readers')` — `BuildingStatistics::toMarkdown(['total' => 12345, 'with_height' => 1234, <ostali brojevi 0>, 'by_source' => [], 'by_class' => []], '2026-11-19.0', '19.18,42.38,19.32,42.52', CarbonImmutable::parse('2026-12-05 10:00:00', 'UTC'))` sadrži `| Ukupno zgrada | 12.345 | 100,0 % |` i `| Sa visinom (\`height\`) | 1.234 | 10,0 % |`.
  - `it('reports an empty table without dividing by zero')` — prazna `buildings` → `| Ukupno zgrada | 0 | – |`.
  - `it('lists every import box')` — `config(['voltis.import_bbox' => '19.18,42.38,19.32,42.52;19.5,42.8,19.55,42.85'])`, komanda sa `--output` → fajl sadrži `` `19.18,42.38,19.32,42.52;19.5,42.8,19.55,42.85` ``.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Buildings/BuildingsReportCommandTest.php`
- [ ] **Step 3: Implementiraj `BuildingStatistics` (jedan agregatni upit sa `count(*) filter (where …)` + dva `group by`) i `BuildingsReportCommand::handle(BuildingStatistics $statistics): int`**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add app/Services/Buildings/BuildingStatistics.php app/Console/Commands/Buildings/BuildingsReportCommand.php tests/Feature/Buildings/BuildingsReportCommandTest.php && git commit -m "feat(buildings): import statistics report"`

---

### Task 4: DuckDB izvoz i `scripts/load_buildings.sh`

**Files:**
- Create: `scripts/overture_import.sql`, `scripts/load_buildings.sh` (`chmod +x`)

**Interfaces:**
- Consumes: komande `voltis:load-buildings` (Task 2) i `voltis:buildings-report` (Task 3); `config('voltis.overture_release')`; `ImportBbox::boxes()` (Faza A).
- Produces: `scripts/load_buildings.sh [release]` → `storage/app/overture/buildings-<release>-<key>.parquet` (snimak, van gita; `<key>` = `cksum` normalizovanih okvira, pa promjena `IMPORT_BBOX` ne koristi tuđi snimak), `…/buildings-<release>-<key>.ndjson`, redovi u `buildings`, izvještaj `docs/reports/overture-buildings-<release>.md`.

`scripts/overture_import.sql` je šablon sa tokenima `{{release}}`, `{{bbox_filter}}`, `{{out}}`: `INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs; SET s3_region = 'us-west-2';` pa `COPY (SELECT id, class, height, num_floors, roof_shape, roof_direction, sources[1].dataset AS source, geometry FROM read_parquet('s3://overturemaps-us-west-2/release/{{release}}/theme=buildings/type=building/*', hive_partitioning = 1) WHERE ({{bbox_filter}}) AND is_underground IS NOT TRUE) TO '{{out}}' (FORMAT PARQUET);`. `{{bbox_filter}}` = za svaki okvir `(bbox.xmin <= <xmax> AND bbox.xmax >= <xmin> AND bbox.ymin <= <ymax> AND bbox.ymax >= <ymin>)`, spojeno sa ` OR ` (okvir zgrade siječe bar jedan okvir uvoza; granicu CG primjenjuje `voltis:load-buildings`).

`scripts/load_buildings.sh` (`#!/usr/bin/env bash`, `set -euo pipefail`, radi iz korijena repoa):
1. `release` = `$1` ili `php artisan tinker --execute 'echo config("voltis.overture_release");'`; mora odgovarati `^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+$`, inače na stderr `Neispravno izdanje Overture-a: '<x>' (npr. 2026-11-19.0).` i `exit 2`.
2. Okviri **iz `ImportBbox::boxes()`** (skripta ne parsira `IMPORT_BBOX`): `php artisan tinker --execute 'foreach (App\Support\ImportBbox::boxes() as $b) { echo $b["xmin"]." ".$b["ymin"]." ".$b["xmax"]." ".$b["ymax"].PHP_EOL; }'` → jedan okvir po liniji (izlaz se hvata sa `2>&1 || true`, pa izuzetak iz `ImportBbox` ne prekida skriptu prije provjere). Bar jedna linija i svaka mora odgovarati `^-?[0-9]+(\.[0-9]+)?( -?[0-9]+(\.[0-9]+)?){3}$` (zaštita prije zamjene u SQL), inače `Neispravan IMPORT_BBOX: '<izlaz>'.` i `exit 2`. `key` = `printf '%s' "<sve linije>" | cksum | cut -d' ' -f1`.
3. `mkdir -p storage/app/overture`. Ako parquet ne postoji: `sed` zamijeni tokene (`{{out}}` = `<parquet>.part`) u privremeni SQL, `duckdb < tmp.sql`, pa `mv <parquet>.part <parquet>`. Ako postoji, ne ide na mrežu.
4. `duckdb -c "INSTALL spatial; LOAD spatial; COPY (SELECT id, class, height, num_floors, roof_shape, roof_direction, source, ST_AsGeoJSON(geometry) AS geometry FROM read_parquet('<parquet>')) TO '<ndjson>' (FORMAT JSON);"` (`INSTALL` ne ide na mrežu kad je proširenje već instalirano; na novoj mašini prvo pokretanje ga preuzme jednom.)
5. `php artisan voltis:load-buildings <ndjson>`, pa `php artisan voltis:buildings-report --release=<release> --output=docs/reports/overture-buildings-<release>.md`.

- [ ] **Step 1: Provjere argumenata koje padaju** — `scripts/load_buildings.sh 'x; DROP TABLE buildings'; echo $?` → `No such file or directory` (skripta još ne postoji).
- [ ] **Step 2: Napiši oba fajla** po opisu iznad.
- [ ] **Step 3: Provjeri** — `bash -n scripts/load_buildings.sh` bez izlaza; `scripts/load_buildings.sh 'x; DROP TABLE buildings'; echo $?` → poruka `Neispravno izdanje Overture-a` i `2`; `IMPORT_BBOX='19.18,42.38,19.32,42.52;oops' scripts/load_buildings.sh 2000-01-01.0; echo $?` → `2` i bez poziva `duckdb` (greška iz `ImportBbox` ili regex-a).
- [ ] **Step 4: Ručna proba bez S3 (nije test; DuckDB proširenja su instalirana u Task 1 Step 2, pa ne ide na mrežu)** — `key=$(printf '%s' "$(php artisan tinker --execute 'foreach (App\Support\ImportBbox::boxes() as $b) { echo $b["xmin"]." ".$b["ymin"]." ".$b["xmax"]." ".$b["ymax"].PHP_EOL; }')" | cksum | cut -d' ' -f1)`; napravi snimak od jedne zgrade: `duckdb -c "LOAD spatial; COPY (SELECT 'smoke-1' AS id, 'house' AS class, 7.5::DOUBLE AS height, 2 AS num_floors, 'gabled' AS roof_shape, 144.0::DOUBLE AS roof_direction, 'voltis-smoke' AS source, ST_GeomFromText('POLYGON((19.2772361 42.4323531, 19.2773565 42.4322291, 19.2772613 42.4321798, 19.2772139 42.43223, 19.2771435 42.4323044, 19.2772361 42.4323531))') AS geometry) TO 'storage/app/overture/buildings-2000-01-01.0-$key.parquet' (FORMAT PARQUET);"`; pa `scripts/load_buildings.sh 2000-01-01.0` → bez preuzimanja, `Učitano zgrada: 1, van Crne Gore: 0, preskočeno: 0.`; `head -1 storage/app/overture/buildings-2000-01-01.0-$key.ndjson` pokazuje `"geometry"` (objekat ili string — loader prima oba). Počisti: `php artisan tinker --execute 'DB::table("buildings")->where("source", "voltis-smoke")->delete();'`, `rm storage/app/overture/buildings-2000-01-01.0-* docs/reports/overture-buildings-2000-01-01.0.md`.
- [ ] **Step 5: Commit** — `git add scripts/overture_import.sql scripts/load_buildings.sh && git commit -m "feat(buildings): DuckDB Overture export and load script"`

---

### Task 5: `PostgisBuildingRepository` — eMapa, pa Overture

**Files:**
- Modify: `app/Services/Buildings/PostgisBuildingRepository.php` (prazna implementacija iz Faze A)
- Test: `tests/Feature/Buildings/PostgisBuildingRepositoryTest.php`

**Interfaces:**
- Consumes: `EmapaClient::buildingAt(float $lat, float $lng): ?EmapaBuilding`, `EmapaClient::parcelAt(...): ?EmapaParcel`; `Geo::point`, `Geo::fromGeoJson`, `Geo::multi`; `MontenegroBorderSeeder` (Faza A Task 6); `BuildingFixtures` (Task 2).
- Produces (ugovor se ne mijenja): `at(float $lat, float $lng): ?BuildingAt`; konstruktor `public function __construct(private EmapaClient $emapa)`. `BuildingAt::$parcel` je `array{id: ?int, parcel_no: string, cadastral_municipality: string, municipality: string}|null`; `BuildingAt::$geometry` je uvijek GeoJSON `Polygon` (koordinate sa 7 decimala).

Redosljed u `at()`:
1. `select bool_or(ST_Contains(geom, <tačka>)) from montenegro_border` → `false` znači van CG: preskoči korake 2–3. `null` (prazna tabela) ili `true` → nastavi.
2. `$building = $this->emapa->buildingAt($lat, $lng)`; `null` → korak 4.
3. Upsert `buildings_emapa` po `id` (`parcel_no`, `cadastral_municipality`, `municipality`, `area_m2`, `height_m`, `roof_code`, `geom = Geo::multi(Geo::fromGeoJson($building->geometry))`, `fetched_at = now()`). Zatim `parcelAt`; ako nije `null`, upsert `parcels` po `id` (isti način za `geom`) i `parcel` iz parcele, inače `parcel` iz polja objekta sa `id: null`. Vrati `BuildingAt(source: 'emapa', geometry: <dio>, areaM2: $building->areaM2, heightM: $building->heightM, numFloors: null, roofShape: null, roofCode: $building->roofCode, roofDirectionDeg: null, parcel: …, buildingId: null, emapaId: $building->id, buildingClass: null)`.
4. Overture: `buildings` gdje `ST_Contains(geom, <tačka>)`, `order by ST_Area(geom), id`, `limit 1`; nema → `null`. Vrati `BuildingAt(source: 'overture', geometry: <dio>, areaM2: ST_Area(ST_Transform(<dio>, 32634)), heightM: height, numFloors: num_floors, roofShape: roof_shape, roofCode: null, roofDirectionDeg: roof_direction, parcel: null, buildingId: id, emapaId: null, buildingClass: class)`.

„Dio" (oba izvora, isti privatni upit): iz `ST_Dump(<geom>)` prvo dio koji sadrži tačku, inače najveći po `ST_Area`; `ST_AsGeoJSON(<dio>, 7)`.

- [ ] **Step 1: Napiši testove koji padaju** — `beforeEach`: `$this->seed(MontenegroBorderSeeder::class)`; `$this->emapa = $this->mock(EmapaClient::class)`; repozitorij = `app(BuildingRepository::class)`. `$showcase` = `new EmapaBuilding(173393, '2090/144', 'PODGORICA III', 'Podgorica', 159.93, 12.0, 'g', BuildingFixtures::polygon(BuildingFixtures::showcaseOutline()))`; `$parcel` = `new EmapaParcel(98765, '2090/144', 'PODGORICA III', 'Podgorica', BuildingFixtures::rectangle(19.27705, 42.43205, 19.27745, 42.43245))` (sintetička parcela oko zgrade). Tačka klika: 42.43226, 19.27724.
  - `it('prefers the eMapa building and stores it lazily')` — `buildingAt` jednom sa `(42.43226, 19.27724)` → `$showcase`; `parcelAt` jednom → `$parcel`. Rezultat: `source` `emapa`, `emapaId` 173393, `buildingId` `null`, `areaM2` 159.93, `heightM` 12.0, `roofCode` `g`, `numFloors`/`roofShape`/`roofDirectionDeg`/`buildingClass` `null`, `geometry['type']` `Polygon`, `coordinates[0][0]` = `[19.2772361, 42.4323531]` ± 1e-7, `parcel` === `['id' => 98765, 'parcel_no' => '2090/144', 'cadastral_municipality' => 'PODGORICA III', 'municipality' => 'Podgorica']`. Red `buildings_emapa` 173393: `ST_SRID(geom)` 4326, `ST_GeometryType` `ST_MultiPolygon`, `Geo::areaM2()` 159,93 ± 2 %, `ST_Y(ST_Centroid(geom))` 42,43226 ± 0,00005, `ST_X` 19,27724 ± 0,00005, `parcel_no` `2090/144`, `roof_code` `g`. Red `parcels` 98765 postoji i sadrži tačku.
  - `it('takes the parcel from the building when eMapa has no parcel')` — `parcelAt` → `null`; `parcel` === `['id' => null, 'parcel_no' => '2090/144', 'cadastral_municipality' => 'PODGORICA III', 'municipality' => 'Podgorica']`; `parcels` prazna.
  - `it('falls back to Overture when eMapa has nothing')` — `buildingAt` → `null`, `parcelAt` se ne zove (`shouldNotReceive`); `insertOverture('ovt-showcase', polygon(showcaseOutline()), ['height' => 12.5, 'num_floors' => 4, 'roof_shape' => 'gabled', 'roof_direction' => 144.0, 'class' => 'apartments'])` → `source` `overture`, `buildingId` `ovt-showcase`, `emapaId` `null`, `areaM2` 159,93 ± 2 %, `heightM` 12.5, `numFloors` 4, `roofShape` `gabled`, `roofDirectionDeg` 144.0, `roofCode` `null`, `parcel` `null`, `buildingClass` `apartments`, `geometry['type']` `Polygon`; `buildings_emapa` prazna.
  - `it('returns the clicked part of a multi-part building as a Polygon')` — `buildingAt` → `null`; `ovt-multi` = `MultiPolygon` od `rectangle(19.2800, 42.4400, 19.2804, 42.4401)` i `rectangle(19.2806, 42.4400, 19.2808, 42.4401)`; klik 42.44005, 19.2807 → `geometry` === `rectangle(19.2806, 42.4400, 19.2808, 42.4401)` (koordinate ± 1e-7), `areaM2` < površine cijele zgrade.
  - `it('picks the smallest building when Overture outlines overlap')` — `ovt-big` = `rectangle(19.2800, 42.4400, 19.2810, 42.4410)`, `ovt-small` = `rectangle(19.2804, 42.4404, 19.2806, 42.4406)`; klik 42.4405, 19.2805 → `buildingId` `ovt-small`; klik 42.4402, 19.2802 → `ovt-big`.
  - `it('returns null when nothing is at the point')` — `buildingAt` → `null`; prazna `buildings` → `null`.
  - `it('does not ask eMapa about points outside Montenegro')` — `shouldNotReceive('buildingAt')`, `shouldNotReceive('parcelAt')`; `insertOverture('ovt-dubrovnik', rectangle(18.0940, 42.6505, 18.0948, 42.6509))`; `at(42.6507, 18.0944)` → `source` `overture`, `buildingId` `ovt-dubrovnik`.
  - `it('asks eMapa when the border table is empty')` — na početku `DB::table('montenegro_border')->delete()`; `buildingAt` jednom → `null`; `at(42.43226, 19.27724)` → `null`.
  - `it('keeps one eMapa row per building across clicks')` — `buildingAt` dvaput → `$showcase`, `parcelAt` dvaput → `$parcel`; `at(42.43226, 19.27724)` i `at(42.43230, 19.27725)` → `buildings_emapa` i `parcels` imaju po 1 red.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Buildings/PostgisBuildingRepositoryTest.php` → `NotImplemented`.
- [ ] **Step 3: Implementiraj `PostgisBuildingRepository::at`** po redosljedu iznad (vezivanje u `VoltisServiceProvider` se ne dira; izuzeci iz `EmapaClient` se ne hvataju — ugovor kaže `null`).
- [ ] **Step 4: Pokreni — PASS** (red `// tok: buildings-import` u `ContainerTest` od sada pada — briše se u Task 9).
- [ ] **Step 5: Commit** — `git add app/Services/Buildings/PostgisBuildingRepository.php tests/Feature/Buildings/PostgisBuildingRepositoryTest.php && git commit -m "feat(buildings): building at a point from eMapa, then Overture"`

---

### Task 6: `GET /api/buildings/at`

**Files:**
- Create: `app/Services/Buildings/BuildingAtPayload.php`
- Modify: `app/Http/Controllers/Api/Buildings/BuildingAtController.php` (501 iz Faze A); `routes/api/buildings.php` se ne mijenja (provjeri)
- Test: `tests/Feature/Buildings/BuildingAtEndpointTest.php`

**Interfaces:**
- Consumes: `BuildingRepository::at` (Task 5); `Sourced::of(mixed $value, string $src, ?string $unit = null)`, `Sources::collect(array $srcKeys)` (Faza A Task 5); `expectMatchesContract(TestResponse $response, string $fixture)` (Faza A Task 9).
- Produces:
  - `BuildingAtPayload::from(BuildingAt $building): array` — ključevi i `src` tačno kao `BuildingAtResponse` iz odluke 3: `area_m2` = `Sourced::of(areaM2, source === 'emapa' ? 'emapa' : 'voltis', 'm²')`; `height_m` = `Sourced::of(heightM, source, 'm')`; `num_floors` = `Sourced::of(numFloors, 'overture')`; `roof_direction_deg` = `Sourced::of(roofDirectionDeg, 'overture', '°')`; svako od njih je `null` kad je vrijednost `null`. `sources` = `Sources::collect` nad `source` i svim `src` iz odgovora (bez duplikata).
  - `BuildingAtController::__invoke(Request $request, BuildingRepository $buildings): JsonResponse` — validacija `lat` `required|numeric|between:-90,90`, `lng` `required|numeric|between:-180,180`, imena polja `geografska širina` / `geografska dužina`; `null` → 404 `{"message": "Ovdje nema ucrtane zgrade."}`; inače 200 sa `BuildingAtPayload::from(...)`.

- [ ] **Step 1: Napiši testove koji padaju** — `EmapaClient` mock kao u Task 5, granica seed-ovana, stvarni repozitorij.
  - `it('answers with the eMapa building')` — `getJson('/api/buildings/at?lat=42.43226&lng=19.27724')` → 200; `expectMatchesContract($response, 'buildings-at.emapa.json')`; `source` `emapa`, `emapa_id` 173393, `building_id` `null`, `area_m2` === `['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa']`, `height_m.value` 12, `height_m.src` `emapa`, `roof_code` `g`, `num_floors` `null`, `parcel.parcel_no` `2090/144`, `geometry.type` `Polygon`, `sources.emapa.needs_source` je bool, `sources` nema drugih ključeva osim `emapa`.
  - `it('answers with the Overture building')` — eMapa `null`; `ovt-showcase` kao u Task 5 → `expectMatchesContract($response, 'buildings-at.overture.json')`; `source` `overture`, `building_id` `ovt-showcase`, `building_class` `apartments`, `area_m2.src` `voltis`, `height_m` === `['value' => 12.5, 'unit' => 'm', 'src' => 'overture']`, `num_floors` === `['value' => 4, 'src' => 'overture']`, `roof_direction_deg.unit` `°`, `parcel` `null`; ključevi `sources` su tačno `overture` i `voltis`.
  - `it('says in Montenegrin that there is no building')` — eMapa `null`, prazne `buildings` → 404, `assertExactJson(['message' => 'Ovdje nema ucrtane zgrade.'])`.
  - `it('rejects bad coordinates')` — dataset: `lat=42.43226` (bez `lng`) → greška `lng`; `lat=abc&lng=19.27` → `lat`; `lat=91&lng=19.27` → `lat`; `lat=42.4&lng=-181` → `lng`. Svaki: 422, `assertJsonValidationErrors([<polje>])`, `EmapaClient` se ne zove.
  - `it('is throttled at 60 requests a minute')` — repozitorij mock-ovan da vrati `null`; 60 zahtjeva → 404, 61. → 429.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Buildings/BuildingAtEndpointTest.php` → 501.
- [ ] **Step 3: Implementiraj `BuildingAtPayload::from` i kontroler**
- [ ] **Step 4: Pokreni — PASS**; `php artisan route:list --name=api.buildings.at` → nepromijenjeno (`throttle:buildings`).
- [ ] **Step 5: Commit** — `git add app/Services/Buildings/BuildingAtPayload.php app/Http/Controllers/Api/Buildings/BuildingAtController.php tests/Feature/Buildings/BuildingAtEndpointTest.php && git commit -m "feat(buildings): GET /api/buildings/at"`

---

### Task 7: Indikativni potencijal — faktor orijentacije i optimum ćelije

**Files:**
- Create: `app/Services/Buildings/OrientationFactor.php`, `app/Services/Buildings/CellOptimums.php`
- Test: `tests/Feature/Buildings/OrientationFactorTest.php`, `tests/Feature/Buildings/CellOptimumsTest.php`

**Interfaces:**
- Consumes: `Parameters::value(string $key): ?float` (nepostojeći ključ baca `MissingParameter`); parametri `orientation_yield_*` (Faza A Task 6); `Aspect::fromCompass(float $compass): float`; `GridCell::center(string $cell)`; `PvgisClient::optimalAngles(float $lat, float $lng): OptimalAngles`; `SourceUnavailable`, `NotImplemented` (Faza A).
- Produces:
  - `OrientationFactor::forAspect(float $aspectDeg): ?float` — aspect se svede na (−180, 180]; linearna interpolacija tačaka (−180, `orientation_yield_north_30`), (−90, `…_east_30`), (−45, `…_southeast_30`), (0, `…_south_30`), (45, `…_southwest_30`), (90, `…_west_30`), (180, `…_north_30`), podijeljeno sa `orientation_yield_optimum`; `null` kad je bilo koja od tih vrijednosti `null`. (Između istoka/zapada i sjevera tabela SPEC §6.1 nema tačaka — linearno je dovoljno za indikativni prikaz; `forRidge` tamo ionako ne ide.)
  - `OrientationFactor::forRidge(float $ridgeBearingDeg): ?float` — vode gledaju na kompas `ridge ± 90`; aspect = `Aspect::fromCompass`; vraća veći `forAspect` od dvije vode.
  - `CellOptimums::forCell(string $cell): ?float` — keš u instanci; red u `grid_cells` sa ne-`null` `optimal_specific_yield` → ta vrijednost bez PVGIS-a; inače `optimalAngles` u centru ćelije → upsert `grid_cells` (`cell`, `lat`, `lng`, `optimal_specific_yield = specificYield`, `fetched_at = now()`) → `specificYield`. `SourceUnavailable` ili `NotImplemented` → `null`, ćelija u `failedCells()`, bez upisa, bez ponovnog pokušaja u istoj instanci. Prekidač (izvoz za cijelu CG pita hiljade ćelija): `NotImplemented` ga otvara odmah, a 3 **uzastopna** `SourceUnavailable` ga otvaraju (uspjeh vraća brojač na 0). Otvoren prekidač: ćelija bez sačuvanog optimuma → `null` i u `failedCells()` **bez** poziva PVGIS-a; sačuvan optimum iz `grid_cells` se i dalje koristi.
  - `CellOptimums::failedCells(): array` (`list<string>`, bez duplikata, redom prvog pojavljivanja).

- [ ] **Step 1: Napiši testove koji padaju**
  - `OrientationFactorTest` (`BuildingFixtures::orientationParameters()` u `beforeEach`; delta 1e-6): `forAspect(0)` = 1402/1411; `forAspect(-45)` = 1325/1411; `forAspect(22.5)` = 1358/1411; `forAspect(90)` = 1109/1411; `forRidge(144.4)` = (1314 − 205 · 9,4/45)/1411 ≈ 0,900905 (krov 2090/144: jugozapadna voda, aspect 54,4); `forRidge(324.4)` isto; `forRidge(90)` = 1402/1411 (sljeme istok–zapad → jug); `forRidge(0)` i `forRidge(180)` = 1123/1411 (istok bolji od zapada); `forAspect(135)` = (1109 + 767)/2/1411; `forAspect(-180)` = `forAspect(180)` = 767/1411; `forAspect(540)` = `forAspect(180)`; `DB::table('parameters')->where('key', 'orientation_yield_west_30')->update(['value' => null])` → `forAspect(60)` je `null`; obrisan red `orientation_yield_optimum` → `MissingParameter`. (Izmjene parametara uvijek prije prvog čitanja — `Parameters` kešira.)
  - `CellOptimumsTest` (`$this->mock(PvgisClient::class)`):
    - `it('asks PVGIS once per cell and stores the optimum')` — `optimalAngles` `->once()` sa `(42.4375, 19.2875)` → `new OptimalAngles(37.0, -2.0, 1411.0)`; `forCell('42.4375_19.2875')` dvaput → 1411.0; red `grid_cells`: `lat` 42.4375, `lng` 19.2875, `optimal_specific_yield` 1411 ± 0,01, `fetched_at` nije `null`; nova instanca (`app(CellOptimums::class)`) → 1411.0 bez novog poziva.
    - `it('uses a stored optimum without calling PVGIS')` — red sa 1390 → 1390.0; `shouldNotReceive('optimalAngles')`.
    - `it('asks PVGIS when the stored optimum is null')` — red sa `null` → poziv → red ažuriran na 1411.
    - `it('leaves the cell without an optimum when PVGIS is not there')` — dataset `new SourceUnavailable('pvgis', 'timeout')`, `new NotImplemented('PvgisClient::optimalAngles')`; `optimalAngles` `->once()` baca → `forCell` dvaput `null`, `failedCells()` === `['42.4375_19.2875']`, `grid_cells` prazna.
    - `it('stops asking PVGIS once it is not implemented')` — `optimalAngles` `->once()` baca `new NotImplemented('PvgisClient::optimalAngles')`; `forCell('42.4375_19.2875')` pa `forCell('42.4625_19.2875')` → oba `null`, `failedCells()` === oba, redom.
    - `it('stops asking PVGIS after three timeouts in a row')` — red `grid_cells` sa 1390 za `42.5125_19.2875`; `optimalAngles` `->times(3)` baca `new SourceUnavailable('pvgis', 'timeout')`; `forCell` za `42.4375_19.2875`, `42.4625_19.2875`, `42.4875_19.2875` pa `42.4125_19.2875` → svi `null` (četvrti bez poziva — `times(3)` to provjerava); `forCell('42.5125_19.2875')` → 1390.0; `failedCells()` ima 4 ćelije.
    - `it('resets the timeout count after a success')` — `optimalAngles` redom: baca, baca, vraća `new OptimalAngles(37.0, -2.0, 1411.0)`, baca, baca, vraća isto (`->times(6)`, `andReturnUsing` sa brojačem) → šest različitih ćelija, peta i šesta se i dalje pitaju; `failedCells()` ima 4 ćelije.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Buildings/OrientationFactorTest.php tests/Feature/Buildings/CellOptimumsTest.php`
- [ ] **Step 3: Implementiraj `OrientationFactor` (`__construct(private Parameters $parameters)`) i `CellOptimums` (`__construct(private PvgisClient $pvgis)`)**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add app/Services/Buildings/OrientationFactor.php app/Services/Buildings/CellOptimums.php tests/Feature/Buildings/OrientationFactorTest.php tests/Feature/Buildings/CellOptimumsTest.php && git commit -m "feat(buildings): orientation factor and PVGIS optimum per grid cell"`

---

### Task 8: Izvoz za pločice (`voltis:export-building-tiles`) i `scripts/build_pmtiles.sh`

**Files:**
- Create: `app/Services/Buildings/BuildingTileExporter.php`, `app/Services/Buildings/TileExportReport.php`
- Create: `app/Console/Commands/Buildings/ExportBuildingTilesCommand.php` (`--command=voltis:export-building-tiles`)
- Create: `scripts/build_pmtiles.sh` (`chmod +x`), `public/tiles/.gitkeep`
- Test: `tests/Feature/Buildings/BuildingTileExporterTest.php`

**Interfaces:**
- Consumes: `OrientationFactor`, `CellOptimums` (Task 7); `GridCell::forPoint(float $lat, float $lng)`; `Parameters::value('floor_height')`, `Parameters::value('assumed_building_height')`.
- Produces:
  - `BuildingTileExporter::export(string $path): TileExportReport` — GeoJSONSeq: jedna linija po zgradi, `{"type":"Feature","geometry":<ST_AsGeoJSON(geom, 7)>,"properties":{…}}`.
  - `final readonly class TileExportReport(int $buildings, int $withPotential, int $withKnownHeight, array $failedCells)`.
  - Komanda `voltis:export-building-tiles {path}` → `Izvezeno zgrada: {buildings}; sa potencijalom: {withPotential}; sa poznatom visinom: {withKnownHeight}.` i, kad `failedCells` nije prazan, **jedno** zbirno upozorenje `Ćelije bez PVGIS optimuma: {count} (npr. {prvih do 5, odvojeno zarezom}) — zgrade u njima nemaju potencijal.` (za cijelu CG to mogu biti hiljade ćelija); uvijek `SUCCESS`.
  - `scripts/build_pmtiles.sh` → `public/tiles/buildings.pmtiles`.

Svojstva po zgradi (izostavljeno = ključa nema):
- `id`; `height_known` = `height !== null || num_floors !== null`;
- `render_height` = `height`, inače `num_floors × floor_height` (ako `floor_height` nije `null`), inače `assumed_building_height`; 1 decimala; izostaje kad je sve `null`;
- `potential` = `(int) round(optimum × faktor)`; `optimum` = `CellOptimums::forCell(GridCell::forPoint(<centroid>))`; faktor se računa **samo kad optimum postoji** (pa `MissingParameter` za `orientation_yield_*` ne ruši izvoz dok PVGIS ne radi): `roof_shape = 'flat'` → 1; inače `OrientationFactor::forRidge(fmod(roof_direction, 180))`, a bez `roof_direction` `forRidge(<sljeme iz obrisa>)`; izostaje kad je optimum, sljeme ili faktor `null`.

Sljeme iz obrisa, u istom upitu (stranice po 1000 preko `lazyById`, zgrade sa `ST_IsEmpty(geom)` se preskaču): `env = ST_OrientedEnvelope(ST_Transform(geom, 32634))`; ako `GeometryType(env) <> 'POLYGON'` → `null`; inače prve tri tačke spoljnog prstena `p1, p2, p3`, duža od stranica `p1p2`/`p2p3` daje pravac, ugao = `degrees(ST_Azimuth(ST_Transform(pA, 4326)::geography, ST_Transform(pB, 4326)::geography))` mod 180 (pravi sjever, ne UTM mreža). Centroid = `ST_Centroid(geom)`.

`scripts/build_pmtiles.sh` (`set -euo pipefail`, korijen repoa): `php artisan voltis:export-building-tiles storage/app/overture/buildings-tiles.geojsonseq`, pa `tippecanoe -o public/tiles/buildings.pmtiles -l buildings -Z14 -z16 --drop-densest-as-needed --extend-zooms-if-still-dropping --read-parallel --force storage/app/overture/buildings-tiles.geojsonseq`, pa `ls -lh public/tiles/buildings.pmtiles`.

- [ ] **Step 1: Napiši testove koji padaju** — `beforeEach`: `orientationParameters()`, `parameter('floor_height', 3.0, 'm')`, `parameter('assumed_building_height', null, 'm')`; `PvgisClient` mock: `optimalAngles` za ćeliju `42.4375_19.2875` → `new OptimalAngles(37.0, -2.0, 1411.0)`; izvoz u privremeni fajl; linije se čitaju sa `json_decode` i indeksiraju po `properties.id`. Zgrade (sve u ćeliji `42.4375_19.2875`):
  - `ovt-showcase`: `polygon(showcaseOutline())`, `height` 12 → `render_height` 12.0, `height_known` `true`, `potential` 1270 ± 4 (sljeme ~144,4° → aspect ~54,4°);
  - `ovt-floors`: `rectangle(19.2800, 42.4400, 19.2804, 42.4401)` (duže istok–zapad), `num_floors` 4 → `render_height` 12.0, `height_known` `true`, `potential` 1402;
  - `ovt-flat`: `rectangle(19.2800, 42.4410, 19.2802, 42.4413)`, `roof_shape` `flat` → `potential` 1411;
  - `ovt-direction`: `rectangle(19.2800, 42.4420, 19.2804, 42.4421)`, `roof_direction` 0 → `potential` 1123 (pravac sljemena pobjeđuje obris);
  - `ovt-unknown`: `rectangle(19.2800, 42.4430, 19.2802, 42.4431)`, bez visine → nema ključa `render_height`, `height_known` `false`.

  Testovi:
  - `it('exports one GeoJSON feature per building with tile properties')` — 5 linija; svaka `type` `Feature`, `geometry.type` `MultiPolygon`, ključevi `properties` ⊆ `[id, render_height, height_known, potential]`; vrijednosti iznad; izvještaj `buildings` 5, `withPotential` 5, `withKnownHeight` 2, `failedCells` `[]`.
  - `it('uses the assumed height when the team sets it')` — `assumed_building_height` = 7.5 (`DB::table('parameters')->where('key', 'assumed_building_height')->update(['value' => 7.5])`) → `ovt-unknown`: `render_height` 7.5, `height_known` `false`.
  - `it('leaves potential out where PVGIS is not available')` — dodatna zgrada `ovt-niksic` = `rectangle(18.9443, 42.7730, 18.9447, 42.7732)`; `optimalAngles` za njenu ćeliju (`GridCell::forPoint(42.7731, 18.9445)`) baca `new NotImplemented('PvgisClient::optimalAngles')` → ta linija nema `potential`, ostalih 5 ima; `failedCells` === `[<ta ćelija>]`.
  - `it('does not need orientation parameters while PVGIS is down')` — `DB::table('parameters')->where('key', 'like', 'orientation_yield_%')->delete()`; novi mock: `optimalAngles` uvijek baca `new SourceUnavailable('pvgis', 'timeout')` → izvoz ne baca, nijedna linija nema `potential`.
  - `it('reports the export on the console')` — komanda sa putanjom → izlaz sadrži `Izvezeno zgrada: 5; sa potencijalom: 5; sa poznatom visinom: 2.`, ne sadrži `Ćelije bez PVGIS optimuma`, `assertSuccessful()`.
  - `it('summarises cells without an optimum in one warning')` — stanje kao u „leaves potential out…" (`ovt-niksic` baca `NotImplemented`), komanda → izlaz sadrži `Ćelije bez PVGIS optimuma: 1 (npr. <ćelija ovt-niksic>)` tačno jednom, `assertSuccessful()`.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Buildings/BuildingTileExporterTest.php`
- [ ] **Step 3: Implementiraj `TileExportReport`, `BuildingTileExporter` (`__construct(private OrientationFactor $orientation, private CellOptimums $optimums, private Parameters $parameters)`), komandu i `scripts/build_pmtiles.sh`**; `public/tiles/.gitkeep` prazan.
- [ ] **Step 4: Pokreni — PASS**; `bash -n scripts/build_pmtiles.sh` bez izlaza.
- [ ] **Step 5: Commit** — `git add app/Services/Buildings/BuildingTileExporter.php app/Services/Buildings/TileExportReport.php app/Console/Commands/Buildings/ExportBuildingTilesCommand.php scripts/build_pmtiles.sh public/tiles/.gitkeep tests/Feature/Buildings/BuildingTileExporterTest.php && git commit -m "feat(buildings): export building tiles with render height and potential"`

---

### Task 9: Stvarni uvoz cijele Crne Gore, pločice, završna provjera i predaja

**Files:**
- Create: `docs/reports/overture-buildings-<release>.md` (piše ga skripta); `public/tiles/buildings.pmtiles` (piše ga skripta, van gita)
- Modify: `tests/Feature/Foundation/ContainerTest.php` (samo red `// tok: buildings-import`), dva ugovorna testa `api.buildings.at` iz Task 1 Step 4 (samo poziv `->skip('tok: buildings-import')`)

Okviri 8 područja eMape (iz `scripts/emapa_browser/console-snippet.js`, `lonMin,latMin,lonMax,latMax`): podgorica `19.18,42.38,19.32,42.52`; niksic `18.90,42.72,19.00,42.84`; bar `19.05,42.07,19.15,42.15`; hnovi `18.52,42.42,18.62,42.48`; budva `18.82,42.26,18.90,42.32`; berane `19.85,42.82,19.92,42.90`; kolasin `19.50,42.80,19.55,42.85`; zabljak `19.10,43.14,19.18,43.18`. Kao `IMPORT_BBOX` (dalje `<OKVIRI_EMAPE>`): `"19.18,42.38,19.32,42.52;18.90,42.72,19.00,42.84;19.05,42.07,19.15,42.15;18.52,42.42,18.62,42.48;18.82,42.26,18.90,42.32;19.85,42.82,19.92,42.90;19.50,42.80,19.55,42.85;19.10,43.14,19.18,43.18"`.

- [ ] **Step 1: Izdanje Overture-a i okvir** — `duckdb -csv -noheader -c "INSTALL httpfs; LOAD httpfs; SET s3_region='us-west-2'; SELECT max(regexp_extract(file, 'release/([^/]+)/', 1)) FROM glob('s3://overturemaps-us-west-2/release/*/theme=buildings/type=building/*.parquet');"` → npr. `2026-11-19.0`. U `.env` ovog worktree-ja (van gita) upiši `OVERTURE_RELEASE=<release>` i `IMPORT_BBOX=18.43,41.85,20.36,43.56`; `php artisan tinker --execute 'dump(App\Support\ImportBbox::boxes());'` → tačno taj jedan okvir. `php artisan tinker --execute 'echo DB::table("montenegro_border")->count();'` → ≥ `1` (inače `php artisan db:seed --class=MontenegroBorderSeeder`).
- [ ] **Step 2: Uvoz cijele CG** — `scripts/load_buildings.sh` → `Učitano zgrada: N, van Crne Gore: V, preskočeno: M.` (N očekivano između 100.000 i 1.500.000, V > 0; van toga provjeri okvir i javi). Drugo pokretanje → bez preuzimanja (parquet postoji), isti N. Provjere (`php artisan tinker --execute 'dump(DB::select(<upit>));'`):
  - `select id, source from buildings where ST_Contains(geom, ST_SetSRID(ST_MakePoint(19.26045, 42.43988), 4326)) order by ST_Area(geom) limit 1` → zgrada Skupštine (demo krov 1), `source` `OpenStreetMap`;
  - `select r.label from roofs r where not exists (select 1 from buildings b where ST_Intersects(b.geom, ST_PointOnSurface(r.geom)))` → prazno (svih 8 demo krovova, uključujući Kolašin, Žabljak i Bar, ima Overture zgradu); inače zabilježi koji fale (Step 9);
  - `select count(*) from buildings where ST_DWithin(geom, ST_SetSRID(ST_MakePoint(19.5126, 42.0683), 4326), 0.02)` → `0` (Skadar je u okviru, ali van granice);
  - broj ćelija sa zgradama (= broj PVGIS poziva pri prvom izvozu poslije spajanja `pvgis-assess`): `select count(distinct (floor(ST_Y(ST_Centroid(geom)) / 0.025), floor(ST_X(ST_Centroid(geom)) / 0.025))) as cells from buildings` → zabilježi C.
  Izvještaj `docs/reports/overture-buildings-<release>.md` postoji; zabilježi ukupno i „Sa poznatom visinom".
- [ ] **Step 3: Klik nad stvarnim podacima (Overture put)** — `php artisan tinker --execute 'app()->instance(App\Contracts\EmapaClient::class, new class implements App\Contracts\EmapaClient { public function buildingAt(float $lat, float $lng): ?App\Contracts\Data\EmapaBuilding { return null; } public function parcelAt(float $lat, float $lng): ?App\Contracts\Data\EmapaParcel { return null; } }); foreach ([[42.43988, 19.26045], <centar demo krova u Kolašinu>, <u Žabljaku>, <u Baru>] as [$lat, $lng]) { $b = app(App\Contracts\BuildingRepository::class)->at($lat, $lng); dump($b ? App\Services\Buildings\BuildingAtPayload::from($b)["source"] : null); }'` (centri: `select label, ST_Y(ST_PointOnSurface(geom)), ST_X(ST_PointOnSurface(geom)) from roofs`) → svaki `overture`; za Skupštinu još `geometry.type` `Polygon`, `area_m2.src` `voltis`. (Stvarni `HttpEmapaClient` stiže spajanjem toka `emapa`; ne zovi eMapu odavde.)
- [ ] **Step 4: Pločice** — `scripts/build_pmtiles.sh` → `Izvezeno zgrada: N; …` i fajl. `head -c 7 public/tiles/buildings.pmtiles` → `PMTiles`; `tippecanoe-decode -c public/tiles/buildings.pmtiles 16 36277 24221 | head -c 800` → svojstva `id`, `height_known` (i `render_height` gdje je visina poznata) za pločicu krova 2090/144. Ako `PvgisClient` još nije implementiran, izlaz ima jedno zbirno upozorenje `Ćelije bez PVGIS optimuma: …` i `potential` nema — to je očekivano u talasu 1. `git status --short public/tiles/` ne pokazuje `buildings.pmtiles` (van gita). `du -m public/tiles/buildings.pmtiles` → S MB.
- [ ] **Step 5: Ako je S > 150 — samo 8 područja eMape** (odluka 5) — u `.env`: `IMPORT_BBOX=<OKVIRI_EMAPE>` (sa navodnicima); `php artisan tinker --execute 'dump(count(App\Support\ImportBbox::boxes()));'` → `8`. Isprazni `buildings` u bazi ovog worktree-ja (`php artisan tinker --execute 'DB::table("buildings")->delete();'` — samo lokalna baza toka; ovo je izuzetak od „ponovni uvoz ne briše", jer se obuhvat smanjuje). Ponovi Step 2 (novi snimak, jer se `<key>` mijenja; N manji; demo krovovi i dalje svi pokriveni — Kolašin, Žabljak i Bar su među 8 područja) i Step 4. Ako je i tada S > 150: `hc send t151 "tok buildings-import: buildings.pmtiles <S> MB i za 8 područja eMape — kako dalje?"` i stani. Ako je S ≤ 150 već u Step 4, ovaj korak preskoči.
- [ ] **Step 6: Ugovorni testovi** — iz dataseta `NotImplemented` u `tests/Feature/Foundation/ContainerTest.php` obriši red `BuildingRepository` sa `// tok: buildings-import` (ništa drugo); iz oba ugovorna testa `api.buildings.at` ukloni `->skip('tok: buildings-import')` (pripremu ne diraj — piše je Faza A, odluka 6). Pokreni te fajlove. Test (b) (Overture) mora proći odmah.
- [ ] **Step 7: Test (a) i tok `emapa`** — test (a) ide kroz stvarni `HttpEmapaClient` (`Http::fake` za `emapa.me/*`), pa prolazi tek kad je `emapa` u grani. Ako je `emapa` već u `main`-u (`git grep -c NotImplemented main -- app/Services/Sources/Emapa/HttpEmapaClient.php` bez izlaza): `git merge main` (fajlovi se ne preklapaju), ponovi Step 6 → oba PASS. Ako nije: **ne vraćaj `skip`**; `hc send t151 "tok buildings-import: sve gotovo osim ugovornog testa api.buildings.at (a) — čeka spajanje emapa"` i čekaj odgovor; poslije spajanja `git merge main` i ponovi. Ako test (a) pada i sa spojenim `emapa`, uzrok je u ovom toku (repozitorij/payload) — popravi ovdje, test ne mijenjaj.
- [ ] **Step 8: Sve provjere** — `php artisan test --compact` → sve PASS ili SKIPPED sa razlogom `tok: …` (nijedan `tok: buildings-import`); `vendor/bin/pint --dirty --format agent` → bez preostalih izmjena; `vendor/bin/phpstan analyse` → `[OK] No errors`.
- [ ] **Step 9: Vlasništvo i commit** — `git diff --name-only main...HEAD` (+ neprijavljeni fajlovi; tri tačke = od zajedničke osnove, pa fajlovi spojeni iz `main`-a ne ulaze) ⊆ putanje iz Global Constraints; pa `git add docs/reports/overture-buildings-<release>.md tests/Feature/Foundation/ContainerTest.php <oba ugovorna testa> && git commit -m "feat(buildings): Overture <release> import for Montenegro, enable contract tests"`.
- [ ] **Step 10: Javi orkestratoru** — `hc send t151 "tok buildings-import: gotovo, stream/buildings-import; Overture <release>, IMPORT_BBOX=<cijela CG 18.43,41.85,20.36,43.56 | 8 područja eMape>: <N> zgrada (van granice odbačeno <V>), poznata visina <x %>, izvještaj docs/reports/overture-buildings-<release>.md; demo krovovi bez Overture zgrade: <nijedan | lista>; public/tiles/buildings.pmtiles <S> MB (van gita); na main-u i serveru u .env postaviti OVERTURE_RELEASE=<release> i IMPORT_BBOX=<vrijednost>, pa scripts/load_buildings.sh i scripts/build_pmtiles.sh; sloj buildings, potencijal: <ima|nema — poslije spajanja pvgis-assess pokreni scripts/build_pmtiles.sh: ~<C> PVGIS poziva (po jedan po ćeliji, keširaju se u grid_cells)>; render_height bez assumed_building_height za <y %> zgrada; poslije spajanja provjeri range: curl -s -o /dev/null -w '%{http_code}' -H 'Range: bytes=0-126' https://voltis.test/tiles/buildings.pmtiles → 206; ugovorni testovi api.buildings.at: oba PASS (main spojen u granu: <da|ne>)"`
