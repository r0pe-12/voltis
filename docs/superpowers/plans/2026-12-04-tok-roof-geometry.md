# Tok `roof-geometry` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Popuniti ugovore `RoofGeometry` (površina, sljeme, azimut vode, centroid, „u Crnoj Gori" iz obrisa) i `HorizonBuilder` (teren iz PVGIS-a + horizont od susjednih zgrada, kombinovan i hešovan) iz Faze A.

**Architecture:** Dvije implementacije iz Faze A (`PostgisRoofGeometry`, `CombinedHorizonBuilder`) i tri pomoćne klase u `app/Services/Roof/`. Metriku računa PostGIS: površinu i omotač u UTM 34N, azimut i udaljenost geodetski (`geography`), pa je sjever pravi sjever. Odluke (izbor vode, lanac visina, uglovi) su u čistom PHP-u. Jedini spoljni izvor je ugovor `PvgisClient` (teren; u testovima mock). eMapa se ne zove: susjedi i visine dolaze samo iz baze (Overture `buildings` i već keširani `buildings_emapa`). Brojevi dolaze iz tabele `parameters`.

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, Mockery, PostgreSQL 18 + PostGIS (`ST_OrientedEnvelope`, `ST_Project`, `ST_MakeValid`, `geography`).

**Spec:** `docs/superpowers/specs/2026-12-04-voltis-design.md` (§1 tačka 2: `NeighborHorizon` ne zove eMapu; §4; §5.3 sa napomenom o metodi azimuta) i `docs/SPEC.md` (§6.1, §6.2, §16). Ugovori: `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` (Task 3–7). Podaci: `docs/design/data/real-data.json` (krov 2090/144).

## Izmjene ugovora (odluke orkestratora, 4.12.)

Zahtjev iz prve verzije ovog plana je riješen; Faza A i dizajn spec su već usklađeni. Plan pretpostavlja ovo stanje:

1. `HorizonResult(array $terrain36, ?array $buildings36, array $combined36, string $hash, array $sourceKeys = [])`. `sourceKeys` su ključevi izvora korišćenih za horizont (`pvgis`, `overture`, `emapa`, `param:neighbor_radius`, `param:floor_height`, `param:assumed_building_height`), za FR-14 i oznaku „pretpostavka" iz SPEC §6.2.
2. `HorizonBuilder::build`:
   - `$excludeBuildingKey` je `'overture:<id>'`, `'emapa:<id>'` ili `null`;
   - `$roofHeightM <= 0` znači „nepoznato" i tada je `buildings36 = null`;
   - susjedi dolaze samo iz baze, bez poziva eMape.
3. `tests/Feature/Foundation/ContainerTest.php`: provjera `NotImplemented` je dataset sa po jednim redom za svaki interfejs, a svaki red nosi komentar `// tok: <ime>`. Task 7 briše samo redove `// tok: roof-geometry` (README, pravilo 6).
4. **NFR-2:** `NeighborHorizon` (FR-17) ne zove eMapu, jer bi 36 poziva na 1 zahtjev/s srušilo cilj < 5 s. eMapa visina se uzima samo iz reda `buildings_emapa` koji je već upisan pri kliku.
5. Aspect po SPEC §6.1 (orijentisani omotač, geodetski azimut) za krov 2090/144 je **55**. Vrijednost 54 u `real-data.json` i primjerima je samo oblik podataka i ne mijenja se.

## Ispravke po pregledu planova (4.12.)

Izvor: `docs/superpowers/plans/review/2026-12-04-odluke.md` (red `roof-geometry`) i `2026-12-04-nalazi.md`.

1. **`RoofFixtures` puni obavezna vremena:** `insertOverture` upisuje `imported_at`, a `insertEmapa` `fetched_at` (obje kolone su NOT NULL u Fazi A, Task 3). → Task 3.
2. **`NeighborSectors` skenira i `buildings_emapa`** (dizajn spec §1 t. 2: „Overture `buildings` i već keširani `buildings_emapa`"). Keširana eMapa zgrada bez Overture para je susjed sa svojim obrisom i visinom. eMapa zgrada koja ima Overture par (sadrži `ST_PointOnSurface` Overture zgrade) se ne broji drugi put, nego samo daje visinu tom paru, kao i do sada. → Task 4, Task 6.
3. **Pokrivenost podacima ostaje vezana za Overture uvoz:** `hasBuildingData` gleda samo okvir uvoza i tabelu `buildings`. Keširana eMapa sama nije pokrivenost, jer sadrži samo kliknute zgrade, pa bi van uvoza „bez susjeda" bio izmišljen podatak.
4. **`import_bbox` čita samo `App\Support\ImportBbox`** (Faza A, Task 5; `IMPORT_BBOX` je jedan ili više okvira `xmin,ymin,xmax,ymax` odvojenih sa `;`). Tok ga ne parsira sam; vidi Dopunu orkestratora.

## Dopuna orkestratora (4.12.)

- `IMPORT_BBOX` je jedan ili više okvira `xmin,ymin,xmax,ymax` odvojenih sa `;`. `hasBuildingData` koristi `App\Support\ImportBbox::contains(lat, lng)` iz Faze A umjesto sopstvenog parsiranja.

## Global Constraints

- Tok mijenja samo `app/Services/Roof/` i `tests/Feature/Roof/`. Ne dira `composer.json`, `package.json`, migracije, modele, `app/Support`, `app/Contracts`, `app/Providers/VoltisServiceProvider.php` ni testove Faze A. Jedini izuzetak je brisanje redova `// tok: roof-geometry` u `tests/Feature/Foundation/ContainerTest.php` (Task 7). Zato su svi testovi toka u `tests/Feature/Roof/`, uključujući i čisto računske.
- „Nema konstanti u kodu": radijus, visina sprata i pretpostavljena visina dolaze iz `parameters` (`neighbor_radius` = 150, `floor_height` = 3.0, `assumed_building_height` = 6.0 sa `needs_source = true` — pretpostavka P+1, seed P1).
- „Nema izmišljenih vrijednosti": kad visina, radijus ili podaci o zgradama nijesu poznati, susjed se ne računa ili je `buildings36 = null`. Nikad se ne uzima rezervni broj.
- Konvencije (dizajn spec §4): aspect 0 = jug, −90 = istok, 90 = zapad, ±180 = sjever. Kompas je 0 = sjever, u smjeru kazaljke. Horizont je 36 vrijednosti od sjevera u smjeru kazaljke na 10°, sa 1 decimalom.
- Geometrija u bazi je uvijek SRID 4326. Površine u metrima se računaju u UTM 34N (`EPSG:32634`).
- eMapa: kod ovog toka **nikad ne zove `EmapaClient`** (dizajn spec §1 tačka 2, NFR-2). eMapa obris i visina susjeda dolaze samo iz tabele `buildings_emapa`.
- Nijedan test ne izlazi na mrežu: `Http::preventStrayRequests()` je globalno uključen, `PvgisClient` je u testovima uvijek mock, a `EmapaClient` je mock sa `shouldNotReceive('buildingAt')` da bi pad bio vidljiv ako ga neko ipak pozove.
- Kod, izuzeci i komentari su na engleskom. Ovaj tok nema tekst za korisnike.
- PHP: zagrade uvijek, tipovi povrata, promovisani konstruktori, PHPDoc oblici nizova; `pint` i `phpstan` (nivo 7) bez grešaka.

## Review Focus

1. **Azimut iz pogrešne ravni:** omotač u stepenima 4326 ili smjer po mrežnom sjeveru UTM-a (konvergencija ≈ −1,2° u Podgorici) umjesto geodetskog azimuta. Krov 2090/144 mora dati tačno 55 (mrežni sjever daje 56), a pravougaonik zarotiran 30° mora dati −60. → Task 3.
2. **Sljeme sjever–jug i `roof_direction` van [0, 180):** kad su obje vode jednako daleko od juga, uvijek se bira istočna (−90). Mora važiti 280° ≡ 100° i 179,96° ≡ 0°. → Task 2.
3. **Nacrtan poligon sa greškom** (nezatvoren prsten, obrnut smjer, „leptir", dvije tačke, kolinearne tačke, lat > 90): gdje je popravka jednoznačna, poligon se popravi; inače `InvalidArgumentException`. Pogrešna površina se nikad ne vraća. → Task 3.
4. **Sektor preko sjevera i rub radijusa:** susjed na 0° ne smije završiti u 350° ili 10°. Susjed na 147 m ulazi, a onaj na 158 m ne ulazi. Niži susjed daje 0, a ne negativan ugao. → Task 4, Task 6.
5. **Zgrada krova među susjedima i eMapa u horizontu:** zgrada krova se nikad ne računa kao susjed, bilo da je prepoznata po ključu `overture:`, po centroidu ili po eMapa paru za ključ `emapa:`. Kod spojenih kuća susjed iza zida ostaje susjed. Keširana eMapa zgrada bez Overture obrisa jeste susjed, a eMapa zgrada sa Overture parom se ne broji dvaput. Gradnja horizonta nikad ne zove `EmapaClient`, ni kad PVGIS padne. → Task 4, Task 6.

## Struktura fajlova

| Fajl | Odgovornost |
|---|---|
| `app/Services/Roof/RidgeOrientation.php` | čista matematika: svođenje sljemena, voda bliža jugu, aspect |
| `app/Services/Roof/PostgisRoofGeometry.php` | `RoofGeometry`: provjera ulaza i jedan SQL (površina, centroid, omotač, granica CG) |
| `app/Services/Roof/SectorHit.php` | DTO: jedan susjed u jednom od 36 sektora |
| `app/Services/Roof/NeighborSectors.php` | SQL: susjedi u radijusu po sektorima iz `buildings` i keširanog `buildings_emapa` (bez dvostrukog brojanja para), isključenja, eMapa visina iz tabele |
| `app/Services/Roof/NeighborHeights.php` | lanac visina susjeda: keširana eMapa → Overture → parametri |
| `app/Services/Roof/CombinedHorizonBuilder.php` | `HorizonBuilder`: teren + uglovi susjeda + kombinacija + heš |
| `tests/Feature/Roof/Support/RoofFixtures.php` | test pomoćnik: obrisi zadati u metrima → GeoJSON 4326, upis u `buildings` i `buildings_emapa`, podaci iz `real-data.json` |

---

### Task 1: Provjera okruženja toka

**Files:** – (samo provjera)

- [ ] **Step 1: Grana, tag i testovi Faze A**

```bash
git branch --show-current                                  # stream/roof-geometry
git merge-base --is-ancestor faza-a HEAD && echo ok         # ok
php artisan test --compact                                  # sve PASS ili SKIPPED
```

- [ ] **Step 2: Ugovori, ljušture i seed postoje**

```bash
grep -n "function analyze" app/Contracts/RoofGeometry.php
grep -n "function build" app/Contracts/HorizonBuilder.php
grep -n "NotImplemented" app/Services/Roof/PostgisRoofGeometry.php app/Services/Roof/CombinedHorizonBuilder.php
grep -n "sourceKeys" app/Contracts/Data/HorizonResult.php
grep -n "excludeBuildingKey" app/Contracts/HorizonBuilder.php
grep -n "tok: roof-geometry" tests/Feature/Foundation/ContainerTest.php   # dva reda: RoofGeometry, HorizonBuilder
grep -n "import_bbox" config/voltis.php
php artisan tinker --execute 'echo implode(",", DB::table("parameters")->whereIn("key", ["neighbor_radius", "floor_height", "assumed_building_height"])->orderBy("key")->pluck("key")->all()), " ", DB::table("montenegro_border")->count();'
```

Expected: svaki `grep` nešto ispiše; tinker ispiše `assumed_building_height,floor_height,neighbor_radius 1`. Ako bilo šta fali ili test pada: `hc send t151 "tok roof-geometry: okruženje nije spremno — <šta>"` i stani.

---

### Task 2: Izbor vode iz sljemena (`RidgeOrientation`)

**Files:**
- Create: `app/Services/Roof/RidgeOrientation.php`
- Test: `tests/Feature/Roof/RidgeOrientationTest.php`

**Interfaces:**
- Consumes: `App\Support\Aspect::fromCompass(float $compass): float` (Faza A Task 5).
- Produces: `final class RidgeOrientation` sa statičkim metodama:
  - `normalizeRidge(float $bearingDeg): float`: rezultat je u `[0, 180)`, zaokružen na 0,1° **prije** konačnog svođenja (179,96 → 180,0 → 0,0);
  - `slopeCompass(float $ridgeBearingDeg): float`: od dvije vode (`ridge + 90` i `ridge + 270`, mod 360) vraća onu bližu kompasu 180. Ako su jednako daleko (sljeme tačno 0,0), vraća istočnu (manji kompas, 90). Istok je u Podgorici malo bolji od zapada (SPEC §6.1: 1.123 naspram 1.109 kWh/kWp);
  - `aspectFromRidge(float $ridgeBearingDeg): float`: `round(Aspect::fromCompass(slopeCompass(normalizeRidge(x))))`, u cijelim stepenima, raspon −90…90.

- [ ] **Step 1: Napiši test koji pada**

```php
use App\Services\Roof\RidgeOrientation;

it('picks the slope closer to south', function (float $ridge, float $aspect) {
    expect(RidgeOrientation::aspectFromRidge($ridge))->toBe($aspect);
})->with([
    'showcase 2090/144, oriented envelope' => [145.0, 55.0],
    'showcase 2090/144, real-data.json' => [144.4, 54.0],
    'east-west ridge' => [90.0, 0.0],
    'north-south ridge breaks the tie to the east' => [0.0, -90.0],
    'north-south ridge, other end' => [180.0, -90.0],
    'almost north-south' => [179.96, -90.0],
    'rotated 30°' => [30.0, -60.0],
    'rotated 120°' => [120.0, 30.0],
    'rotated 150°' => [150.0, 60.0],
    'Overture bearing past 180°' => [280.0, 10.0],
    'negative bearing' => [-35.0, 55.0],
]);

it('normalizes the ridge bearing into [0, 180)', function () {
    expect(RidgeOrientation::normalizeRidge(280.0))->toBe(100.0)
        ->and(RidgeOrientation::normalizeRidge(-35.0))->toBe(145.0)
        ->and(RidgeOrientation::normalizeRidge(179.96))->toBe(0.0)
        ->and(RidgeOrientation::normalizeRidge(360.0))->toBe(0.0);
});

it('returns the compass of the chosen slope', function () {
    expect(RidgeOrientation::slopeCompass(145.0))->toBe(235.0)
        ->and(RidgeOrientation::slopeCompass(0.0))->toBe(90.0);
});
```

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Roof/RidgeOrientationTest.php`
Expected: FAIL, `Class "App\Services\Roof\RidgeOrientation" not found`.

- [ ] **Step 3: Implementiraj `RidgeOrientation`** sa potpisima iz Interfaces (`fmod` dva puta zbog negativnih uglova).

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
git add app/Services/Roof/RidgeOrientation.php tests/Feature/Roof/RidgeOrientationTest.php
git commit -m "feat(roof): choose the roof slope closer to south from the ridge"
```

---

### Task 3: `PostgisRoofGeometry`

**Files:**
- Modify: `app/Services/Roof/PostgisRoofGeometry.php` (tijelo umjesto `NotImplemented`)
- Create: `tests/Feature/Roof/Support/RoofFixtures.php`
- Test: `tests/Feature/Roof/PostgisRoofGeometryTest.php`

**Interfaces:**
- Consumes: `RidgeOrientation` (Task 2); `App\Support\Geo::fromGeoJson(array $geometry): Expression` (Faza A Task 4); tabela `montenegro_border` (seed `MontenegroBorderSeeder`); `App\Contracts\Data\RoofAnalysis`.
- Produces:
  - `PostgisRoofGeometry::analyze(array $polygon, string $roofType, ?float $roofDirectionDeg): RoofAnalysis`. Ulaz `$polygon` je GeoJSON `Polygon` ili `MultiPolygon` u 4326 (`[lng, lat]`), a `$roofDirectionDeg` je Overture `roof_direction` (kompasni smjer sljemena, bilo koji raspon) ili `null`. Vraća:
    - `areaM2`: UTM 34N, 2 decimale;
    - `aspectDeg`: cijeli stepeni, PVGIS konvencija;
    - `aspectSource`: `roof_direction`, `oriented_envelope` ili `flat_default`. Vrijednosti `emapa` i `user` postavlja pozivalac, nikad ova klasa;
    - `ridgeBearingDeg`: `[0, 180)`, 1 decimala; `null` za `flat`;
    - `centroidLat`, `centroidLng`: 6 decimala;
    - `inMontenegro`.

    Neispravan ulaz baca `InvalidArgumentException`, a prazna `montenegro_border` baca `LogicException` (bez granice se „u CG" ne nagađa).
  - `Tests\Feature\Roof\Support\RoofFixtures` (koriste ga Task 4–6), statičke metode:
    - `realData(): array` (dekodiran `docs/design/data/real-data.json`), `showcasePolygon(): array` (`roof.outline_lonlat` kao GeoJSON Polygon), `terrain36(): array` (`horizon.terrain_36_from_north_cw`);
    - `offset(float $lat, float $lng, float $eastM, float $northM): array{0: float, 1: float}` (`[lng, lat]`). Metri po stepenu: lat `111132.92 − 559.82·cos 2φ + 1.175·cos 4φ`, lng `111412.84·cos φ − 93.5·cos 3φ`;
    - `rectangle(float $lat, float $lng, float $lengthM, float $widthM, float $longSideBearingDeg): array`: Polygon sa centrom u tački i zatvorenim prstenom. Duža stranica ide u pravcu `(sin b, cos b)` (istok, sjever), a kraća u pravcu `(cos b, −sin b)`;
    - `squareAt(float $lat, float $lng, float $bearingDeg, float $distanceM, float $sizeM): array`: kvadrat sa stranicama sjever/istok, sa centrom `distanceM` od tačke u pravcu `bearingDeg`;
    - `insertOverture(array $polygon, ?float $height = null, ?int $numFloors = null, ?string $id = null): string`: `DB::table('buildings')->insert(...)` sa `geom = Geo::multi(Geo::fromGeoJson(...))` i `imported_at = now()` (NOT NULL). Vraća `id` (podrazumijevano `'test-'.Str::uuid()`);
    - `insertEmapa(int $id, array $polygon, ?float $heightM): void`: `DB::table('buildings_emapa')->insert(...)` sa `geom = Geo::multi(Geo::fromGeoJson(...))`, `parcel_no` `'2090/145'`, K.O. `'Podgorica III'`, opština `'Podgorica'`, `area_m2` 100 i `fetched_at = now()` (NOT NULL).

**Algoritam** (jedan `DB::selectOne`). Izraz `Geo::fromGeoJson($polygon)` se ugradi preko `->getValue(DB::connection()->getQueryGrammar())`, a ostale vrijednosti idu kao binding:
1. `geom = ST_CollectionExtract(ST_MakeValid(<fromGeoJson>), 3)`, `utm = ST_Transform(geom, 32634)`.
2. `area = ST_Area(utm)`, centroid = `ST_Centroid(geom)`.
3. `ring = ST_ExteriorRing(ST_OrientedEnvelope(utm))`. Za stranice (tačka 1 → 2) i (2 → 3) uzimaju se dužina u UTM-u i **geodetski** azimut `degrees(ST_Azimuth(ST_Transform(a, 4326)::geography, ST_Transform(b, 4326)::geography))`.
4. `in_montenegro = EXISTS(SELECT 1 FROM montenegro_border b WHERE ST_Intersects(b.geom, centroid))` i `border_loaded = EXISTS(SELECT 1 FROM montenegro_border)`.

U PHP-u, **prije SQL-a**:
- `roofType` mora biti `flat`, `mono` ili `gable`;
- `type` mora biti `Polygon` ili `MultiPolygon`;
- svaki vanjski prsten mora imati ≥ 3 različite tačke;
- nezatvoren prsten se zatvori;
- mora važiti −180 ≤ lng ≤ 180 i −90 ≤ lat ≤ 90.

**Poslije SQL-a:**
- `area <= 0` baca `InvalidArgumentException`;
- `flat`: aspect 0,0, izvor `flat_default`, sljeme `null`;
- `mono` se računa kao `gable`;
- ako je `roofDirectionDeg !== null`: sljeme je `normalizeRidge(roofDirectionDeg)`, izvor `roof_direction`;
- inače se sljeme bira iz omotača, izvor `oriented_envelope`. Kandidati su stranice čija je dužina ≥ 99 % najduže (`private const RIDGE_TIE_TOLERANCE = 0.01`, algoritamska tolerancija, a ne parametar iz izvora). Bira se kandidat čija je voda (`slopeCompass`) najbliža 180; pri izjednačenju se bira manji kompas vode.

> Napomena: `real-data.json` ima `aspect_deg_pvgis: 54`, izračunat iz najduže stranice obrisa (144,4°). Metoda iz SPEC §6.1 (orijentisani omotač) daje sljeme 145,0° i aspect **55**, što je orkestrator potvrdio kao ispravno (dizajn spec §5.3). Test pinuje 55.

- [ ] **Step 1: Napiši test koji pada**

```php
use App\Services\Roof\PostgisRoofGeometry;
use Database\Seeders\{MontenegroBorderSeeder, ParametersSeeder};
use Illuminate\Support\Facades\DB;
use Tests\Feature\Roof\Support\RoofFixtures;

beforeEach(fn () => $this->seed([ParametersSeeder::class, MontenegroBorderSeeder::class]));

it('analyzes the showcase roof 2090/144', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'gable', null);

    expect($roof->areaM2)->toEqualWithDelta(159.95, 0.02)          // katastar: 159,93
        ->and($roof->ridgeBearingDeg)->toEqualWithDelta(145.0, 0.1)
        ->and($roof->aspectDeg)->toBe(55.0)                       // mrežni sjever UTM-a bi dao 56
        ->and($roof->aspectSource)->toBe('oriented_envelope')
        ->and($roof->centroidLat)->toEqualWithDelta(42.432266, 0.000002)
        ->and($roof->centroidLng)->toEqualWithDelta(19.27725, 0.000002)
        ->and($roof->inMontenegro)->toBeTrue();
});

it('takes the ridge from the longer side', function (float $bearing, float $ridge, float $aspect) {
    $roof = app(PostgisRoofGeometry::class)
        ->analyze(RoofFixtures::rectangle(42.44, 19.26, 20, 10, $bearing), 'gable', null);

    expect($roof->ridgeBearingDeg)->toEqualWithDelta($ridge, 0.1)
        ->and($roof->aspectDeg)->toBe($aspect)
        ->and($roof->areaM2)->toEqualWithDelta(199.94, 0.05);
})->with([
    'north-south' => [0.0, 0.0, -90.0],
    'east-west' => [90.0, 90.0, 0.0],
    'rotated 30°' => [30.0, 30.0, -60.0],
    'rotated 120°' => [120.0, 120.0, 30.0],
    'rotated 150°' => [150.0, 150.0, 60.0],
]);

it('picks the southern slope of a square roof', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::rectangle(42.44, 19.26, 10, 10, 0), 'gable', null);

    expect($roof->ridgeBearingDeg)->toEqualWithDelta(90.0, 0.1)->and($roof->aspectDeg)->toBe(0.0);
});

it('treats a mono-pitch roof like a gable', function () {
    expect(app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'mono', null)->aspectDeg)->toBe(55.0);
});

it('uses the Overture roof direction when present', function () {
    $roof = app(PostgisRoofGeometry::class)
        ->analyze(RoofFixtures::rectangle(42.44, 19.26, 20, 10, 30), 'gable', 280.0);

    expect($roof->ridgeBearingDeg)->toBe(100.0)
        ->and($roof->aspectDeg)->toBe(10.0)
        ->and($roof->aspectSource)->toBe('roof_direction');
});

it('faces flat roofs south', function () {
    $roof = app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'flat', 280.0);

    expect($roof->aspectDeg)->toBe(0.0)
        ->and($roof->aspectSource)->toBe('flat_default')
        ->and($roof->ridgeBearingDeg)->toBeNull()
        ->and($roof->areaM2)->toEqualWithDelta(159.95, 0.02);
});

it('tolerates drawing defects', function (Closure $variant) {
    $roof = app(PostgisRoofGeometry::class)->analyze($variant(RoofFixtures::showcasePolygon()), 'gable', null);

    expect($roof->areaM2)->toEqualWithDelta(159.95, 0.02)->and($roof->aspectDeg)->toBe(55.0);
})->with([
    'reversed ring' => [fn (array $p) => ['type' => 'Polygon', 'coordinates' => [array_reverse($p['coordinates'][0])]]],
    'unclosed ring' => [fn (array $p) => ['type' => 'Polygon', 'coordinates' => [array_slice($p['coordinates'][0], 0, -1)]]],
    'multipolygon' => [fn (array $p) => ['type' => 'MultiPolygon', 'coordinates' => [$p['coordinates']]]],
]);

it('repairs a self-intersecting outline', function () {
    $c = RoofFixtures::rectangle(42.44, 19.26, 20, 10, 90)['coordinates'][0];
    $bowTie = ['type' => 'Polygon', 'coordinates' => [[$c[0], $c[2], $c[1], $c[3], $c[0]]]];

    expect(app(PostgisRoofGeometry::class)->analyze($bowTie, 'gable', null)->areaM2)->toEqualWithDelta(99.97, 0.5);
});

it('rejects unusable input', function (array $polygon, string $roofType) {
    app(PostgisRoofGeometry::class)->analyze($polygon, $roofType, null);
})->throws(InvalidArgumentException::class)->with([
    'point' => [['type' => 'Point', 'coordinates' => [19.26, 42.44]], 'gable'],
    'two points' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.26, 42.44]]]], 'gable'],
    'collinear' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 42.44], [19.2601, 42.44], [19.2602, 42.44], [19.26, 42.44]]]], 'gable'],
    'latitude out of range' => [['type' => 'Polygon', 'coordinates' => [[[19.26, 95.0], [19.27, 95.0], [19.27, 95.1], [19.26, 95.0]]]], 'gable'],
    'unknown roof type' => [RoofFixtures::showcasePolygon(), 'hip'],
]);

it('knows when a roof is outside Montenegro', function (float $lat, float $lng) {
    expect(app(PostgisRoofGeometry::class)->analyze(RoofFixtures::rectangle($lat, $lng, 10, 10, 0), 'flat', null)->inMontenegro)->toBeFalse();
})->with([
    'Dubrovnik' => [42.6507, 18.0944],
    'Skadar' => [42.0683, 19.5126],
    'Trebinje' => [42.7114, 18.3442],
]);

it('refuses to guess without the border', function () {
    DB::table('montenegro_border')->delete();

    app(PostgisRoofGeometry::class)->analyze(RoofFixtures::showcasePolygon(), 'gable', null);
})->throws(LogicException::class);
```

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Roof/PostgisRoofGeometryTest.php`
Expected: FAIL (`NotImplemented`, odnosno `RoofFixtures` ne postoji).

- [ ] **Step 3: Napiši `RoofFixtures`, pa implementiraj `PostgisRoofGeometry::analyze`** po algoritmu iznad.

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
git add app/Services/Roof/PostgisRoofGeometry.php tests/Feature/Roof/Support/RoofFixtures.php tests/Feature/Roof/PostgisRoofGeometryTest.php
git commit -m "feat(roof): roof area, ridge, slope aspect and border check from the outline"
```

---

### Task 4: `NeighborSectors` — susjedi po sektorima

**Files:**
- Create: `app/Services/Roof/SectorHit.php`, `app/Services/Roof/NeighborSectors.php`
- Test: `tests/Feature/Roof/NeighborSectorsTest.php`

**Interfaces:**
- Consumes: tabele `buildings` i `buildings_emapa` (Faza A Task 3); `App\Support\Geo::point(float $lat, float $lng): Expression`; `RoofFixtures` (Task 3).
- Produces:
  - `final readonly class SectorHit(int $directionDeg, string $buildingId, float $distanceM, ?float $heightM, ?int $numFloors, float $pointLat, float $pointLng, ?int $emapaId, ?float $emapaHeightM)`:
    - `directionDeg` ∈ {0, 10, …, 350};
    - `buildingId` je Overture `id`, a za keširanu eMapa zgradu bez Overture para `'emapa:<id>'`;
    - `heightM` i `numFloors` su iz Overture-a (`null` za eMapa zgradu bez para);
    - `pointLat` i `pointLng` su `ST_PointOnSurface` susjeda;
    - `emapaId` i `emapaHeightM` su iz reda `buildings_emapa`: za Overture susjeda to je eMapa par koji sadrži tu tačku (inače `null`), a za eMapa zgradu bez para njen sopstveni red.
  - `NeighborSectors::scan(float $lat, float $lng, float $radiusM, ?string $excludeOvertureId, ?int $excludeEmapaId): list<SectorHit>`: sortirano po `directionDeg`, pa po `distanceM`, pa po `buildingId`.
  - `NeighborSectors::hasBuildingData(float $lat, float $lng): bool`: `true` samo kad `ImportBbox::contains(lat, lng)` (Faza A: tačka u bar jednom okviru `IMPORT_BBOX`) i tabela `buildings` nije prazna. Neispravan ili prazan `IMPORT_BBOX` daje `false` (`ImportBbox::contains` tada vraća `false`, odluka N14). Redovi u `buildings_emapa` se ne računaju (lijeni keš kliknutih zgrada, nije pokrivenost). Config se čita pri svakom pozivu, ne u konstruktoru.

**SQL** (`scan`, jedan upit):
- **Sektori:** `d ∈ generate_series(0, 350, 10)`. Sektor `d` je klin `ST_MakePolygon(ST_MakeLine(ARRAY[p, A(d−5), A(d), A(d+5), p]))`, gdje je `A(x) = ST_Project(p::geography, :r, radians((x + 360) % 360))::geometry`. Tačke luka su geodetske, pa je sjever pravi sjever, a sektor 0 pokriva 355°–5°.
- **Kandidati** su `UNION ALL` dva skupa sa istim kolonama (`building_id, geom, height_m, num_floors, pos, emapa_id, emapa_height_m`). Oba koriste GiST filter `geom && ST_Envelope(ST_Buffer(p::geography, :r)::geometry)` i `ST_DWithin(geom::geography, p::geography, :r)`:
  1. **Overture:** `buildings b` sa eMapa parom `LEFT JOIN LATERAL (SELECT id, height_m FROM buildings_emapa e WHERE ST_Contains(e.geom, ST_PointOnSurface(b.geom)) ORDER BY id LIMIT 1)`; `building_id = b.id`.
  2. **Keširana eMapa bez para:** `buildings_emapa e` za koji `NOT EXISTS (SELECT 1 FROM buildings b WHERE b.geom && e.geom AND ST_Contains(e.geom, ST_PointOnSurface(b.geom)))`; `building_id = 'emapa:' || e.id`, `height_m` i `num_floors` `NULL`, `emapa_id = e.id`, `emapa_height_m = e.height_m`. Isti uslov para kao u 1, pa se nijedna zgrada ne broji dvaput.
- **Isključuju se:**
  - Overture `b.id = :excludeOverture`;
  - svaka zgrada (iz oba skupa) sa `ST_Intersects(geom, p)` (zgrada u kojoj je centroid krova);
  - svaka zgrada čiji je `emapa_id = :excludeEmapa` (Overture par ili sama eMapa zgrada).
- **Pogodak:** `ST_Intersects(geom, klin)`. `distance_m = ST_Distance(p::geography, ST_Intersection(geom, klin)::geography)`, samo kad je `distance_m > 0`.

- [ ] **Step 1: Napiši test koji pada**

```php
use App\Services\Roof\NeighborSectors;
use Tests\Feature\Roof\Support\RoofFixtures;

it('finds a tower due east in exactly one sector', function () {
    $id = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)
        ->and($hits[0]->directionDeg)->toBe(90)
        ->and($hits[0]->buildingId)->toBe($id)
        ->and($hits[0]->distanceM)->toEqualWithDelta(58.0, 0.1)
        ->and($hits[0]->heightM)->toBe(32.0)
        ->and($hits[0]->emapaId)->toBeNull();
});

it('keeps a tower due north in the sector across north', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 0, 60, 4), height: 32.0);

    expect(collect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null))->pluck('directionDeg')->all())->toBe([0]);
});

it('spreads a wide neighbour over several sectors', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 30, 10), height: 20.0);

    $hits = collect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null));

    expect($hits->pluck('directionDeg')->all())->toBe([80, 90, 100])
        ->and($hits[0]->distanceM)->toEqualWithDelta(25.1, 0.1)
        ->and($hits[1]->distanceM)->toEqualWithDelta(25.0, 0.1)
        ->and($hits[2]->distanceM)->toEqualWithDelta(25.1, 0.1);
});

it('respects the radius edge', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 149, 4), height: 32.0);
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 270, 160, 4), height: 32.0);

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)->and($hits[0]->distanceM)->toEqualWithDelta(147.0, 0.2);
});

it('never counts the roof building as a neighbour', function () {
    RoofFixtures::insertOverture(RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0), height: 12.0);          // sadrži centroid
    $tower = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    expect(app(NeighborSectors::class)->scan(42.44, 19.26, 150, $tower, null))->toBe([]);
});

it('reads eMapa heights already stored and excludes the roof by its eMapa id', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertEmapa(900001, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 40.0);

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)                                                   // par se ne broji dvaput
        ->and($hits[0]->buildingId)->not->toStartWith('emapa:')
        ->and($hits[0]->emapaId)->toBe(900001)
        ->and($hits[0]->emapaHeightM)->toBe(40.0)
        ->and(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, 900001))->toBe([]);
});

it('counts a stored eMapa building that Overture lacks', function () {
    RoofFixtures::insertEmapa(900003, RoofFixtures::squareAt(42.44, 19.26, 180, 40, 6), 20.0);
    RoofFixtures::insertEmapa(900004, RoofFixtures::rectangle(42.44, 19.26, 20, 10, 0), 9.0);   // sadrži centroid krova

    $hits = app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, null);

    expect($hits)->toHaveCount(1)
        ->and($hits[0]->directionDeg)->toBe(180)
        ->and($hits[0]->buildingId)->toBe('emapa:900003')
        ->and($hits[0]->distanceM)->toEqualWithDelta(37.0, 0.1)
        ->and($hits[0]->heightM)->toBeNull()
        ->and($hits[0]->numFloors)->toBeNull()
        ->and($hits[0]->emapaId)->toBe(900003)
        ->and($hits[0]->emapaHeightM)->toBe(20.0)
        ->and(app(NeighborSectors::class)->scan(42.44, 19.26, 150, null, 900003))->toBe([]);
});

it('knows where building data exists', function () {
    config(['voltis.import_bbox' => '19.18,42.38,19.32,42.52']);
    $sectors = app(NeighborSectors::class);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeFalse();                        // prazna tabela

    RoofFixtures::insertEmapa(900005, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 20.0);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeFalse();                        // keširana eMapa nije pokrivenost

    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeTrue()
        ->and($sectors->hasBuildingData(42.82291, 19.52117))->toBeFalse();          // Kolašin, van okvira zadatog u testu

    config(['voltis.import_bbox' => '']);

    expect($sectors->hasBuildingData(42.44, 19.26))->toBeFalse();
});
```

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Roof/NeighborSectorsTest.php`
Expected: FAIL, `Class "App\Services\Roof\NeighborSectors" not found`.

- [ ] **Step 3: Implementiraj `SectorHit` i `NeighborSectors`** po SQL-u iznad (jedan `DB::select` za `scan`).

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
git add app/Services/Roof/SectorHit.php app/Services/Roof/NeighborSectors.php tests/Feature/Roof/NeighborSectorsTest.php
git commit -m "feat(roof): neighbouring buildings per horizon sector"
```

---

### Task 5: `NeighborHeights` — visine susjeda

**Files:**
- Create: `app/Services/Roof/NeighborHeights.php`
- Modify: `tests/Feature/Roof/Support/RoofFixtures.php` (dodaj `sectorHit`)
- Test: `tests/Feature/Roof/NeighborHeightsTest.php`

**Interfaces:**
- Consumes: `SectorHit` (Task 4); `App\Support\Parameters::value(string $key): ?float` (`floor_height`, `assumed_building_height`).
- Produces (test): `RoofFixtures::sectorHit(int $dir, string $id, float $dist, ?float $h = null, ?int $floors = null, ?int $emapaId = null, ?float $emapaH = null): SectorHit`. Tačka zavisi samo od `id`, kao `ST_PointOnSurface` iste zgrade: `pointLat = 42.44 + (crc32($id) % 1000) / 1e6`, `pointLng = 19.26`.
- Produces: `NeighborHeights::__construct(Parameters $parameters)` i `resolve(array $hits): array{heights: array<string, float>, sources: list<string>}`:
  - `heights` je po `buildingId`, samo za susjede sa poznatom visinom, redom prvog pojavljivanja u `$hits`;
  - `sources` su jedinstveni i sortirani ključevi korišćenih izvora (`emapa`, `overture`, `param:floor_height`, `param:assumed_building_height`).

**Pravila po susjedu** (redom; važi prvo koje da broj > 0). Nema poziva prema eMapi (odluka 4). Keširana eMapa zgrada bez Overture para (`heightM` i `numFloors` `null`) prolazi pravilo 1, inače pravilo 4.
1. `emapaHeightM` iz `buildings_emapa` (`SectorHit`) → `emapa`.
2. Overture `heightM` → `overture`.
3. `numFloors > 0` i `floor_height !== null` → `numFloors × floor_height` → `overture` + `param:floor_height`.
4. `assumed_building_height !== null` → ta vrijednost → `param:assumed_building_height`.
5. Inače susjed ne ulazi u `heights`.

- [ ] **Step 1: Napiši test koji pada**

```php
use App\Services\Roof\NeighborHeights;
use Database\Seeders\ParametersSeeder;
use Illuminate\Support\Facades\DB;
use Tests\Feature\Roof\Support\RoofFixtures;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

it('prefers the stored eMapa height', function () {
    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58, 32.0, null, 900001, 40.0)]))
        ->toBe(['heights' => ['a' => 40.0], 'sources' => ['emapa']]);
});

it('mixes sources across neighbours and sectors', function () {
    $hits = [
        RoofFixtures::sectorHit(80, 'a', 60, 32.0, null, 900001, 40.0),
        RoofFixtures::sectorHit(90, 'a', 58, 32.0, null, 900001, 40.0),
        RoofFixtures::sectorHit(90, 'b', 80, 15.0),
    ];

    expect(app(NeighborHeights::class)->resolve($hits))
        ->toBe(['heights' => ['a' => 40.0, 'b' => 15.0], 'sources' => ['emapa', 'overture']]);
});

it('falls back to floors times floor height', function () {
    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58, null, 7)]))
        ->toBe(['heights' => ['a' => 21.0], 'sources' => ['overture', 'param:floor_height']]);
});

it('ignores non-positive heights and an unset assumed height', function () {
    DB::table('parameters')->where('key', 'assumed_building_height')->update(['value' => null]);  // seed P1 ima 6,0; prije prvog čitanja Parameters

    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58), RoofFixtures::sectorHit(180, 'b', 30, 0.0, 0)]))
        ->toBe(['heights' => [], 'sources' => []]);
});

it('marks the assumed height as its own source', function () {
    DB::table('parameters')->where('key', 'assumed_building_height')->update(['value' => 20]);  // prije prvog čitanja Parameters

    expect(app(NeighborHeights::class)->resolve([RoofFixtures::sectorHit(90, 'a', 58)]))
        ->toBe(['heights' => ['a' => 20.0], 'sources' => ['param:assumed_building_height']]);
});
```

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Roof/NeighborHeightsTest.php`
Expected: FAIL, `Class "App\Services\Roof\NeighborHeights" not found`.

- [ ] **Step 3: Dodaj `RoofFixtures::sectorHit`, pa implementiraj `NeighborHeights`** po pravilima iznad.

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
git add app/Services/Roof/NeighborHeights.php tests/Feature/Roof/Support/RoofFixtures.php tests/Feature/Roof/NeighborHeightsTest.php
git commit -m "feat(roof): neighbour heights from stored eMapa, Overture and parameters"
```

---

### Task 6: `CombinedHorizonBuilder`

**Files:**
- Modify: `app/Services/Roof/CombinedHorizonBuilder.php` (tijelo umjesto `NotImplemented`)
- Modify: `tests/Feature/Roof/Support/RoofFixtures.php` (dodaj `buildingsHorizon`)
- Test: `tests/Feature/Roof/CombinedHorizonBuilderTest.php`

**Interfaces:**
- Consumes: `App\Contracts\PvgisClient::horizon(float $lat, float $lng): array` (36 vrijednosti); `NeighborSectors` (Task 4); `NeighborHeights` (Task 5); `App\Support\Horizon::combine(array $terrain, ?array $buildings): array` i `Horizon::hash(array $horizon): string`; `Parameters::value('neighbor_radius')`; `App\Exceptions\SourceUnavailable`.
- Produces (test): `RoofFixtures::buildingsHorizon(array $values): array`: 36 puta `0.0`, a na zadatim indeksima (`[9 => 19.0]`) zadate vrijednosti.
- Produces (za `pvgis-assess`): `CombinedHorizonBuilder::__construct(PvgisClient $pvgis, NeighborSectors $sectors, NeighborHeights $heights, Parameters $parameters)` (bez `EmapaClient`) i `build(float $lat, float $lng, float $roofHeightM, ?string $excludeBuildingKey): HorizonResult`:
  - **`excludeBuildingKey`:** `overture:<id>` → `excludeOvertureId`; `emapa:<cijeli broj>` → `excludeEmapaId`; `null` → ništa; bilo šta drugo → `InvalidArgumentException`. Ključ se provjerava prije bilo kog poziva.
  - **`terrain36`:** prvo `PvgisClient::horizon($lat, $lng)`. `SourceUnavailable` prolazi dalje i tada se baza o susjedima ne čita.
  - **`buildings36` je `null`** kad je `roofHeightM <= 0`, kad je `neighbor_radius` `null` ili kad `hasBuildingData` vrati `false`.
  - **Inače `buildings36` ima 36 vrijednosti:**
    - za sektor `i = directionDeg / 10` uzima se maksimum `rad2deg(atan((h − roofHeightM) / distanceM))` po susjedima koji imaju visinu u `heights`;
    - donja granica je 0;
    - zaokruženo na 1 decimalu.
  - **`combined36`** = `Horizon::combine(terrain36, buildings36)`, a **`hash`** = `Horizon::hash(combined36)`.
  - **`sourceKeys`:** sortirani jedinstveni ključevi. `pvgis` je uvijek tu. Kad je `buildings36 !== null`, dodaju se i `overture` (skup susjeda počiva na Overture uvozu, i kad je jedini pogodak keširana eMapa zgrada), `param:neighbor_radius` i `sources` iz `NeighborHeights`.

- [ ] **Step 1: Napiši test koji pada**

```php
use App\Contracts\{EmapaClient, PvgisClient};
use App\Exceptions\SourceUnavailable;
use App\Services\Roof\CombinedHorizonBuilder;
use App\Support\Horizon;
use Database\Seeders\ParametersSeeder;
use Mockery\MockInterface;
use Tests\Feature\Roof\Support\RoofFixtures;

beforeEach(function () {
    $this->seed(ParametersSeeder::class);
    config(['voltis.import_bbox' => '19.18,42.38,19.32,42.52']);
    $this->terrain = RoofFixtures::terrain36();
    $this->mock(PvgisClient::class, fn (MockInterface $m) => $m->shouldReceive('horizon')->andReturn($this->terrain));
    $this->mock(EmapaClient::class, fn (MockInterface $m) => $m->shouldNotReceive('buildingAt'));   // odluka 4: bez eMape
});

it('combines the PVGIS terrain with a taller neighbour', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->terrain36)->toBe($this->terrain)
        ->and($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([9 => 19.0]))      // atan(20 / 58)
        ->and($result->combined36[9])->toBe(19.0)
        ->and($result->combined36[0])->toBe(3.8)
        ->and($result->combined36[8])->toBe(5.3)
        ->and($result->hash)->toBe(Horizon::hash($result->combined36))
        ->and($result->sourceKeys)->toBe(['overture', 'param:neighbor_radius', 'pvgis']);
});

it('lets a stored eMapa height override Overture', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertEmapa(900002, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 40.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([9 => 25.8]))      // atan(28 / 58)
        ->and($result->sourceKeys)->toBe(['emapa', 'overture', 'param:neighbor_radius', 'pvgis']);
});

it('uses a stored eMapa building that Overture lacks', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 270, 100, 4), height: 5.0);       // niži susjed, daje 0
    RoofFixtures::insertEmapa(900003, RoofFixtures::squareAt(42.44, 19.26, 180, 40, 6), 20.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([18 => 12.2]))     // atan(8 / 37)
        ->and($result->sourceKeys)->toBe(['emapa', 'overture', 'param:neighbor_radius', 'pvgis']);
});

it('uses floors when the height is missing', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), numFloors: 7);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([9 => 8.8]))       // atan(9 / 58)
        ->and($result->sourceKeys)->toContain('param:floor_height');
});

it('never returns negative angles for lower neighbours', function () {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 8.0);

    $result = app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);

    expect($result->buildings36)->toBe(RoofFixtures::buildingsHorizon([]))
        ->and($result->combined36)->toBe($this->terrain);
});

it('excludes the roof building by key', function (Closure $key) {
    $tower = RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);
    RoofFixtures::insertEmapa(900001, RoofFixtures::squareAt(42.44, 19.26, 90, 60, 6), 40.0);

    expect(app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, $key($tower))->buildings36)
        ->toBe(RoofFixtures::buildingsHorizon([]));
})->with([
    'overture key' => [fn (string $id) => "overture:{$id}"],
    'emapa key' => [fn (string $id) => 'emapa:900001'],
]);

it('does not invent neighbours where no building data exists', function (float $lat, float $lng, float $roofHeight) {
    RoofFixtures::insertOverture(RoofFixtures::squareAt(42.44, 19.26, 90, 60, 4), height: 32.0);

    $result = app(CombinedHorizonBuilder::class)->build($lat, $lng, $roofHeight, null);

    expect($result->buildings36)->toBeNull()
        ->and($result->combined36)->toBe($this->terrain)
        ->and($result->sourceKeys)->toBe(['pvgis']);
})->with([                                                                               // okvir zadat u beforeEach
    'Kolašin, outside the configured import box' => [42.82291, 19.52117, 12.0],
    'unknown roof height' => [42.44, 19.26, 0.0],
]);

it('rejects a malformed building key', function () {
    app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, 'roof-1');
})->throws(InvalidArgumentException::class);

it('passes PVGIS outages through', function () {
    $this->mock(PvgisClient::class, fn (MockInterface $m) => $m->shouldReceive('horizon')->andThrow(new SourceUnavailable('pvgis', 'timeout')));

    app(CombinedHorizonBuilder::class)->build(42.44, 19.26, 12.0, null);
})->throws(SourceUnavailable::class);
```

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Roof/CombinedHorizonBuilderTest.php`
Expected: FAIL (`NotImplemented`).

- [ ] **Step 3: Dodaj `RoofFixtures::buildingsHorizon`, pa implementiraj `CombinedHorizonBuilder::build`** po Interfaces, uključujući `sourceKeys`.

- [ ] **Step 4: Pokreni — očekuje se PASS**

Run: `php artisan test --compact tests/Feature/Roof`
Expected: svi testovi toka PASS.

- [ ] **Step 5: Commit**

```bash
git add app/Services/Roof/CombinedHorizonBuilder.php tests/Feature/Roof/Support/RoofFixtures.php tests/Feature/Roof/CombinedHorizonBuilderTest.php
git commit -m "feat(roof): combined terrain and neighbour horizon"
```

---

### Task 7: Završna provjera i predaja

**Files:**
- Modify: `tests/Feature/Foundation/ContainerTest.php` (samo brisanje redova `// tok: roof-geometry`)
- Modify: testovi sa `->skip('tok: roof-geometry')`, ako postoje

- [ ] **Step 1: Skini ugovorne skip-ove i redove toka**

Run: `grep -rn "tok: roof-geometry" tests/`
Expected: dva reda u `tests/Feature/Foundation/ContainerTest.php` (dataset `NotImplemented` za `RoofGeometry` i `HorizonBuilder`), a drugdje obično ništa, jer tok nema API rutu. Obriši ta dva reda iz dataset-a i ništa drugo u fajlu. Ako negdje postoji `->skip('tok: roof-geometry')`, ukloni samo taj poziv.

- [ ] **Step 2: Cijeli test paket**

Run: `php artisan test --compact`
Expected: sve PASS ili SKIPPED (`tok: …` drugih tokova), uključujući `ContainerTest` (vezivanje `RoofGeometry` → `PostgisRoofGeometry` i `HorizonBuilder` → `CombinedHorizonBuilder`).

- [ ] **Step 3: Stil i statička analiza**

Run: `vendor/bin/pint --dirty --format agent && vendor/bin/phpstan analyse`
Expected: pint bez preostalih izmjena, phpstan `[OK] No errors`.

- [ ] **Step 4: Vlasništvo nad fajlovima i commit**

Run: `git diff --name-only main...HEAD`
Expected: samo putanje pod `app/Services/Roof/` i `tests/Feature/Roof/`, plus `tests/Feature/Foundation/ContainerTest.php` (i test iz Step 1, ako je imao `skip`).

```bash
git add tests/Feature/Foundation/ContainerTest.php app/Services/Roof tests/Feature/Roof
git commit -m "test(roof): drop roof-geometry placeholder checks"
```

- [ ] **Step 5: Javi orkestratoru**

```bash
hc send t151 "tok roof-geometry: gotovo, stream/roof-geometry, RoofGeometry (UTM 34N, geodetski azimut; 2090/144 → sljeme 145,0°, aspect 55) + HorizonBuilder (PVGIS teren + susjedi iz baze: Overture i keširani buildings_emapa u neighbor_radius, bez eMapa poziva; sourceKeys); <N> testova"
```
