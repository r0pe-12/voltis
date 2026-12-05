# Tok `geocode-sources` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Geokodiranje adrese „prvo lokalno" (eMapa `addresses` → `streets` → Nominatim) iza `GET /api/geocode`, `GET /api/parameters` sa svim važećim parametrima i izvorima, i stranica `/izvori` po dizajnu `izvori-1440/390`.

**Architecture:** `HttpNominatimClient` (`app/Services/Sources/Nominatim/`) je rezervni izvor: keš 7 dana, globalni lock ≤ 1 zahtjev/s, 2 ponovna pokušaja, pa `SourceUnavailable`. `LocalFirstGeocoder` (`app/Services/Geocoding/`) raščlani upit (`AddressQuery`: tekst, kućni broj, naselje), traži u `addresses` i `streets` preko `pg_trgm` `word_similarity` nad tekstom bez dijakritika, a Nominatim zove samo kad lokalno nema ničega. Kontroleri samo validiraju i oblikuju JSON. Stranica `/izvori` čita `/api/parameters` kroz API klijent Faze A i grupiše parametre u redove za prikaz (`features/sources/parameter-rows.ts`).

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, PostgreSQL 18 + PostGIS + `pg_trgm`, Redis (keš i lock; u testovima `array`); React 19, TypeScript, Inertia 3, Tailwind v4, shadcn, vitest (`vp test`) + `@testing-library/react` + jsdom.

**Spec:** `docs/superpowers/specs/2026-12-04-voltis-design.md` (§1 tačka 1, §5.2 `addresses`/`streets`, §6.1, §6.3 geocode, §10) i `docs/SPEC.md` (§5 Nominatim, §10 API, §12.1 ekran 7 „Izvori", §15 NFR-7/8, §18 atribucije); ugovori: `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` (Task 3 šema, Task 4 `Geo`, Task 5 `Parameters`/`Sources`/`SourceUnavailable`, Task 6 parametri, Task 7 `NominatimClient`, `Geocoder`, `GeocodeCandidate`, Task 9 rute i primjeri, Task 10 `apiGet`, `formatNumber`, `formatDate`, tipovi); tabele puni tok `emapa` (`docs/superpowers/plans/2026-12-04-tok-emapa.md`, Task 3). Dizajn: `docs/design/export/izvori-1440.png`, `izvori-390.png`, `ds-komponente.png` (bedževi „nepotvrđeno", poruka greške), `docs/design/tokens.json`.

## Zahtjev za izmjenu ugovora — prihvaćeno

Odluka orkestratora: oblik ispod je ugovor. Faza A (Task 9 Step 2) pravi `geocode.json` i `parameters.json` „po planu `2026-12-04-tok-geocode-sources.md`", tj. po ovoj sekciji — uključujući TS tipove i pripremu ugovornih testova.

1. **`resources/js/fixtures/geocode.json` i `GeocodeResponse`** — `candidates` je niz `GeocodeCandidate` u snake_case JSON-u, `sources` je rječnik `SourceInfo` samo za izvore koji se pojavljuju u `candidates` (uvijek JSON objekat, `{}` kad je prazan):

   ```json
   {
     "candidates": [
       { "label": "Podgorica, Aerodromska 22", "lat": 42.431993, "lng": 19.277539, "source": "emapa" }
     ],
     "sources": { "emapa": "<tačno Sources::info('emapa')>" }
   }
   ```

   TS: `type GeocodeCandidate = { label: string; lat: number; lng: number; source: 'emapa' | 'nominatim' }`, `type GeocodeResponse = { candidates: GeocodeCandidate[]; sources: Record<string, SourceInfo> }`. Ugovorni test za `GET /api/geocode` u tabelu `addresses` upiše samo taj red, **sa svim kolonama koje geokoder čita**: `label` `Podgorica, Aerodromska 22`, `settlement` `Podgorica`, `street` `Aerodromska`, `house_no` `22`, `lat` 42.431993, `lng` 19.277539, `point` = `Geo::point(42.431993, 19.277539)` (`lat`, `lng` — potpis Faze A), `source` `emapa`, `fetched_at` = sada — i pozove `?q=Aerodromska 22 Podgorica` bez ijednog HTTP poziva. Bez `settlement`/`street`/`house_no` lokalna pretraga ne nađe red, zahtjev ode u Nominatim i `preventStrayRequests` obori test. `sources` je rječnik sa dinamičkim ključevima, pa ga helper poredi samo po obliku vrijednosti (Faza A, B5); odgovor ipak ima tačno ključ `emapa`, kao primjer.
   *Zašto:* bez ovoga primjer, TS tip i odgovor se razilaze (Review Focus 5 Faze A), a `map` i `chat` čitaju isti tip.

2. **`resources/js/fixtures/parameters.json` i `ParametersResponse`** — jedan red po ključu, važeći danas, sortirano po `key`; izvor je `ParameterValue::toSourceInfo()`:

   ```json
   {
     "parameters": [
       { "key": "albedo", "value": 0.2, "unit": "fraction", "valid_from": "2026-01-01", "valid_to": null,
         "source": { "label": "<source_label iz seed-a>", "url": "<source_url iz seed-a>", "date": null, "needs_source": false } },
       { "key": "assumed_building_height", "value": 6.0, "unit": "m", "valid_from": "2026-01-01", "valid_to": null,
         "source": { "label": "Pretpostavka P+1 = 2 × `floor_height`; MONSTAT 55/2025 (posredno)", "url": "https://www.monstat.org/uploads/files/popis%202021/saopstenja/RELEASE_DWELLINGS%202023_IV.pdf", "date": null, "needs_source": true } },
       …,
       { "key": "energy_price_vt", "value": 0.052424, "unit": "EUR/kWh", "valid_from": "2026-01-01", "valid_to": null,
         "source": { "label": "EPCG cjenovnik 2026, Tabela 1, Osnovni model", "url": "https://www.epcg.com/cijene", "date": null, "needs_source": false } },
       …
     ]
   }
   ```

   Primjer je **stvarni ishod** `GET /api/parameters` poslije `ParametersSeeder` na dan 2026-12-04: svih 46 ključeva iz Faze A Task 6 (za ključeve sa više redova — mrežni kapacitet, gubici VT/NT i fiksni dio — red važeći tog dana, iz 2026), sortirano po `key`, pa je prvi element `albedo`. `source` svakog elementa je tačno ono što `toSourceInfo()` daje iz seed-a — Faza A Task 6 ne daje `source_date` nijednom parametru, pa je `source.date` `null` (nema zahtjeva za `source_date`). Pravilo helpera Faze A: **svaki** element niza u odgovoru mora odgovarati obliku **bar jednog** elementa niza u primjeru, a `null` u odgovoru prolazi samo gdje je u primjeru `null`. Poslije odluke P1 (`review/2026-12-04-odluke.md`, „Treći krug") svaka stavka seed-a ima vrijednost i `source.url`, a `needs_source: true` ima samo `assumed_building_height`; jedini `null` u odgovoru su `valid_to` i `source.date`, koji su `null` i u primjeru. Primjer zato nema element sa `value: null` (TS tip i dalje dozvoljava `null`, a test koji ga provjerava sam postavlja takav red — Task 7). Pošto primjer nosi svih 46 stavki, svaka stavka odgovora ima i svoj tačan par. TS: `type ParameterItem = { key: string; value: number | null; unit: string | null; valid_from: string; valid_to: string | null; source: SourceInfo }`, `type ParametersResponse = { parameters: ParameterItem[] }`. Ugovorni test: `$this->seed(ParametersSeeder::class)` pa `GET /api/parameters`.

   `geocode.json`: elementi `candidates` nemaju `null` polja (`label`, `lat`, `lng`, `source` uvijek postoje), pa jedan element pokriva oblik.

**Ako se u Task 1 ipak vidi drugačiji oblik** (primjer, TS tip ili priprema ugovornog testa): ne prilagođavaj ugovor — javi orkestratoru (Task 1 Step 7) i stani.

## Odluke ovog plana

- **Bez `unaccent`.** Faza A uključuje samo `postgis` i `pg_trgm`, a ljudi pišu „Zeljeznicka", „Medjedovica" (a u eMapi postoji i „Njegoseva" bez kvačica). Upit i kolone se „presavijaju" istim pravilom u PHP-u i SQL-u (`AddressQuery::fold`/`foldSql`: mala slova, `č ć → c`, `š → s`, `ž → z`, `đ → dj`). Trigram indeks na `label` se zato ne koristi; upit ide sekvencijalno preko ~39.000 redova — mjeri se u Task 9 (cilj < 300 ms po upitu).
- **Naselje iz upita je prednost, ne filter.** Poznata naselja su `distinct settlement` iz `addresses` (u stvarnim podacima 13: Podgorica, Bar, Berane, Herceg Novi, Kolašin, Budva, Drijenak, Žabljak, Nikšić, Babljak, Bakovici, Radigojno, Polje). „Aerodromska 22 Berane" vraća Berane prvo, Podgoricu drugo. Filter samo u slučaju „naselje + broj" bez ulice („Babljak 74").
- **Kućni broj se poklapa tačno.** „Aerodromska 2" nikad ne vraća „Aerodromska 22". Kad broj ne postoji, vraća se ulica (tačka na liniji ulice) — dizajn spec §5.2: `streets` su rezerva „kad nema kućnog broja".
- **Tačka ulice** = `ST_ClosestPoint(geom, ST_Centroid(geom))` — uvijek na liniji, radi i za `MultiLineString` iz više dijelova (918 od 2.361 ulica). `streets` nema naselje, pa je oznaka `"<naselje najbliže adrese>, <ime ulice>"`; ista oznaka iz dva segmenta (npr. dvije „Avda Međedovića" u Podgorici) daje jednog kandidata.
- **`source`:** kandidati iz `addresses` i `streets` imaju `source = 'emapa'`, iz Nominatim-a `'nominatim'` (ugovor `GeocodeCandidate`).
- **Nominatim:** `GET https://nominatim.openstreetmap.org/search` sa `q`, `format=jsonv2`, `countrycodes=me`, `limit=5`, `accept-language=sr-Latn` (latinica; bez `name:sr-Latn` Nominatim vraća običan `name`); oznaka = `display_name` bez prepravki. User-Agent iz `config('voltis.nominatim_user_agent')`. Keš 7 dana po normalizovanom upitu (i prazan rezultat); neuspjeh se ne kešira. Dizajn spec §10: do 3 pokušaja (2 ponovna), svaki prolazi kroz isti lock kao emapa (`Cache::lock(…, 1)->block(5)`, lock se ne oslobađa), pa je pauza između pokušaja ≥ 1 s.
- **Odgovori `/api/geocode`:** pogodak → 200; nigdje ništa → 200 sa `candidates: []`; Nominatim ne radi, a lokalno nema ničega → 503 sa porukom (nikad prazna lista koja izgleda kao „adresa ne postoji"). Validacija `q`: `required|string|min:3|max:200`, naziv polja „adresa". `app/Http/Requests/` nije u vlasništvu toka, pa validacija ide kroz `$request->validate()`.
- **Upit se ne loguje.** Adresa koju korisnik kuca može biti njegova kuća; log `nominatim_unavailable` nosi samo `reason`, `status` i `attempt`.
- **`/izvori` prikazuje sve parametre** (SPEC §12.1, ekran 7). Tabela u Task 7 pokriva svih 46 ključeva Faze A Task 6 (uključujući `fixed_fee_monthly_le_*`, `oie_free_kwh_month`, `discount_max_kwh_period`, 8 `orientation_yield_*`, `vat_rate`, `consumption_nt_share`) crnogorskim nazivom; parovi i grupe se spajaju u jedan red. Za ključeve Faze A nijedan sirov engleski ključ se ne pojavljuje u UI-ju — test u Task 7 pada ako ijedan ključ primjera `parameters.json` završi u rezervnom redu. Rezervni red (ključ kao naziv) ostaje samo kao zaštita za ključ dodat poslije ovog plana — nijedan parametar nije sakriven. Izvor sa oznakom koja počinje sa `SPEC` prikazuje se kao „naše pravilo" (kao u dizajnu); link samo za `http(s)` URL (seed za stavke „SPEC §x" ima `docs/SPEC.md`, što na sajtu nije stranica).
- **Odstupanja od dizajna, namjerna:** emisioni faktor je jedna vrijednost „0,739 kg/kWh" (IFI v3.2, odluka P1; dizajn spec §13); red „eMapa" u izvorima ima ritam „na klik; adrese: uvoz 4.12.2026." (adrese nijesu per-klik); uz „Tarife VT/NT za 2026." postoje posebni redovi „Mrežarina VT/NT" i „Naknada za gubitke u mreži VT/NT"; datumi preko `formatDate` Faze A („26.11.2026.", bez razmaka — odluka N8); seed Faze A ne daje `source_date`, pa kolona „Datum" pokazuje „—" dok tim ne upiše datume (bez izmišljenih datuma iz dizajna); 46 parametara umjesto 10 iz dizajna (SPEC §12.1: svi parametri).

## Global Constraints

- Mijenjaš **samo** `app/Services/Sources/Nominatim/`, `app/Services/Geocoding/`, `app/Http/Controllers/Api/Geocode/`, `app/Http/Controllers/Api/Sources/`, `routes/api/geocode.php`, `resources/js/pages/sources/`, `resources/js/features/sources/`, `tests/Feature/Geocoding/`; u Task 9 još samo: brišeš dva reda `// tok: geocode-sources` iz dataseta `NotImplemented` u `tests/Feature/Foundation/ContainerTest.php` i skidaš `->skip('tok: geocode-sources')` sa ugovornih testova. Ostale fajlove Faze A (`composer.json`, `package.json`, migracije, modeli, `app/Support`, `app/Contracts`, `VoltisServiceProvider`, `tests/Fixtures/`, `resources/js/{types,fixtures,stores,lib,layouts,components}`, `resources/css/app.css`) samo čitaš.
- Redosljed geokodiranja: „prvo preko lokalne tabele `addresses` (eMapa), pa `streets`, pa Nominatim ako nema pogodka. Svaki kandidat nosi `source` (`emapa` ili `nominatim`)."
- Nominatim (SPEC §5, NFR-7, usage policy): samo sa servera, keš, ≤ 1 zahtjev/s za cijelu aplikaciju, identifikujući User-Agent, bez autocomplete-a (server: `q` ≥ 3 znaka, `throttle:geocode` 30/min po IP-u iz Faze A), atribucija „© OpenStreetMap contributors" na `/izvori`.
- „Nema izmišljenih vrijednosti": kad izvor ne odgovori — jasna poruka; nikad podrazumijevane koordinate ili vrijednost parametra.
- Pregledač zove samo `/api/*` (nikad Nominatim ni druge izvore direktno).
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` globalno) i nijedan test ne čita `storage/app/emapa`.
- Tekst za korisnike na crnogorskom (latinica, ijekavica); kod, rute i komentari na engleskom. Brojevi u UI-ju kroz `formatNumber` (`sr-Latn-ME`: „1.300", „0,739"); boje, fontovi, radijusi i razmaci samo iz tokena (`tokens.json` → CSS varijable Faze A); bez Google fontova.
- Geometrija u bazi SRID 4326; `addresses.lat`/`lng` su `decimal(9,6)` (u JSON-u kao broj).

## Review Focus

1. **Upit bez dijakritika ili sa „dj"** („zeljeznicka stanica kolasin", „Avda Medjedovica") i obrnuto (u podacima „Njegoseva", korisnik kuca „Njegoševa") — očekivano: isti pogodak. → testovi u Task 3 i Task 4.
2. **Ista adresa u dva grada** („Aerodromska 22" postoji u Podgorici i Beranama) — bez grada oba kandidata; sa gradom u upitu taj grad prvi. → test u Task 4.
3. **Kućni broj koji ne postoji** („Aerodromska 23 Podgorica") — očekivano: ulica (tačka na liniji), ne susjedna kuća „Aerodromska 2"/„22". → test u Task 4.
4. **Nominatim ne radi, a lokalno nema ničega** — očekivano: 503 sa porukom, neuspjeh se ne kešira (sljedeći upit pita ponovo), lokalni pogoci rade i bez Nominatim-a. → testovi u Task 2 i Task 5.
5. **Parametar bez vrijednosti ili nepoznat ključ** (`energy_price_vt = null` koji test sam postavi — seed poslije P1 nema `null` vrijednosti; novi `emapa.hs.g`, par kojem fali jedan ključ) — očekivano: red sa „—" i „nepotvrđeno", nikad sakriven. → testovi u Task 7.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera, bez commita)

- [ ] **Step 1: Grana i zavisnosti** — `git rev-parse --abbrev-ref HEAD` → `stream/geocode-sources`; `git merge-base --is-ancestor faza-a HEAD && echo ok` → `ok`. `test -f app/Services/Sources/Emapa/EmapaBulkImporter.php && echo emapa` — ako ne ispiše `emapa`, pokreni `git merge --no-edit main` (tok kreće tek kad je `emapa` spojen) i provjeri ponovo.
- [ ] **Step 2: Baza i config** — `grep -E '^DB_DATABASE=' .env .env.testing` → dva različita imena sa `geocode`, drugo završava sa `_testing`; `php artisan config:show voltis.nominatim_user_agent` → neprazno.
- [ ] **Step 3: Ugovori Faze A** — `ls app/Contracts/{NominatimClient,Geocoder}.php app/Contracts/Data/GeocodeCandidate.php app/Services/Sources/Nominatim/HttpNominatimClient.php app/Services/Geocoding/LocalFirstGeocoder.php app/Http/Controllers/Api/Geocode/GeocodeController.php app/Http/Controllers/Api/Sources/ParametersController.php app/Support/{Geo,Sources,Parameters,ParameterValue}.php app/Exceptions/SourceUnavailable.php routes/api/geocode.php resources/js/pages/sources/index.tsx resources/js/fixtures/{geocode,parameters}.json tests/Fixtures/sources/nominatim_search.json` — svi postoje. `php artisan route:list --path=api/geocode` → `api.geocode` sa `throttle:geocode`; `php artisan route:list --path=api/parameters` → `api.parameters`. `php artisan db:table addresses` i `db:table streets` → kolone iz Faze A Task 3.
- [ ] **Step 4: Oblik ugovora** — `cat resources/js/fixtures/geocode.json resources/js/fixtures/parameters.json` i `grep -n -A10 -E "GeocodeResponse|ParametersResponse|ParameterItem" resources/js/types/contracts.ts`. Mora odgovarati sekciji „Zahtjev za izmjenu ugovora — prihvaćeno" (`parameters.json`: 46 stavki, prvi `albedo` sa ne-`null` `value` i `source.url`, `assumed_building_height` sa `value` 6 i `source.needs_source` `true`, `energy_price_vt` sa `value` 0.052424 i `source.url` `https://www.epcg.com/cijene`, ključevi `network_losses_fee_vt` i `network_losses_fee_nt` postoje, a `network_losses_fee` ne); razlika → Step 7. `grep -rln "tok: geocode-sources" tests/` → ugovorni testovi za `geocode` i `parameters` i `ContainerTest.php`; ugovorni test za `geocode` upisuje adresu `Podgorica, Aerodromska 22` sa `settlement` `Podgorica`, `street` `Aerodromska`, `house_no` `22` i ne lažira HTTP, a za `parameters` pokreće `ParametersSeeder` — inače Step 7. `grep -n "api.parameters" routes/api/geocode.php` → ruta je u fajlu ovog toka (Faza A Task 9). `grep -n "tok: geocode-sources" tests/Feature/Foundation/ContainerTest.php` → tačno dva reda (`NominatimClient`, `Geocoder`).
- [ ] **Step 5: Frontend Faze A** — `grep -E '"(lucide-react|@testing-library/react|@testing-library/jest-dom|jsdom)"' package.json` (ako nema `lucide-react`, ikonice u Task 8 su inline SVG); `test -f resources/js/test/setup.ts && echo setup` → `setup` (jest-dom, `cleanup`, jsdom dodaci — tok ih ne pravi sam); `grep -n "class ApiError" -A3 resources/js/lib/api.ts` → konstruktor `(status: number, message: string, errors = {})`; `ls resources/js/components/ui/{badge,button,skeleton}.tsx`; `grep -rn "parameters" resources/js/routes/api/index.ts` (Wayfinder funkcija za `api.parameters`; ako je nema, Task 8 koristi `'/api/parameters'`); `grep -rln "TELETEH" resources/js/components resources/js/lib` (da li layout izvozi niz atribucija — ako izvozi, Task 8 ga uvozi umjesto svog).
- [ ] **Step 6: Testovi Faze A** — `php artisan test --compact` → sve PASS ili SKIPPED; `npm run types:check` i `npm run test` prolaze.
- [ ] **Step 7: Ako bilo šta ne važi** — `hc send t151 "tok geocode-sources: okruženje nije spremno — <šta tačno>"` i stani.

---

### Task 2: `HttpNominatimClient` — poziv, keš, lock, ponovni pokušaji

**Files:**
- Modify: `app/Services/Sources/Nominatim/HttpNominatimClient.php` (prazna implementacija iz Faze A)
- Create: `tests/Feature/Geocoding/GeocodingFixtures.php` (pomoćna klasa, `namespace Tests\Feature\Geocoding`)
- Test: `tests/Feature/Geocoding/HttpNominatimClientTest.php`

**Interfaces:**
- Consumes: `App\Contracts\NominatimClient`, `GeocodeCandidate(string $label, float $lat, float $lng, string $source)`, `SourceUnavailable(string $source, string $reason)`, `config('voltis.nominatim_user_agent')`.
- Produces: `search(string $query): array` — `list<GeocodeCandidate>`, `source = 'nominatim'`, najviše 5; poslije 3 neuspješna pokušaja baca `SourceUnavailable('nominatim', <reason posljednjeg>)`. Javne konstante: `BASE_URL = 'https://nominatim.openstreetmap.org'`, `CACHE_TTL_DAYS = 7`, `RATE_LOCK = 'nominatim:rate-limit'`, `LOCK_WAIT_SECONDS = 5`, `TIMEOUT_SECONDS = 5`, `CONNECT_TIMEOUT_SECONDS = 3`, `MAX_ATTEMPTS = 3`, `RESULT_LIMIT = 5`. `static cacheKey(string $query): string` → `'nominatim:search:'.sha1(<normalizovan upit>)`, gdje je normalizovan = `mb_strtolower` od upita sa `trim` i razmacima svedenim na jedan.
- Produces (testovi): `GeocodingFixtures::nominatimResponse(): array` — sintetički `jsonv2` odgovor od 3 stavke: (1) `lat` `"42.4319930"`, `lon` `"19.2775390"`, `display_name` `"22, Aerodromska, Zabjelo, Podgorica, Glavni grad Podgorica, 81000, Crna Gora"`; (2) `lat` `"42.4410000"`, `lon` `"19.2630000"`, `display_name` `"Trg nezavisnosti, Podgorica, Crna Gora"`; (3) stavka bez `lat` (`display_name` `"Pokvarena stavka"`). Ostala polja (`place_id`, `osm_type`, `osm_id`, `category`, `type`, `importance`, `boundingbox`) popuni kao u `tests/Fixtures/sources/nominatim_search.json`.

Redosljed u `search`:
1. Upit za Nominatim = `trim` + razmaci svedeni na jedan (velika slova ostaju). Keš (podrazumijevani store) ima `cacheKey` → mapiraj sačuvano tijelo; bez lock-a i zahtjeva.
2. Do `MAX_ATTEMPTS` puta: `Cache::lock(self::RATE_LOCK, 1)->block(self::LOCK_WAIT_SECONDS)` (lock se ne oslobađa; `LockTimeoutException` → odmah `SourceUnavailable` sa razlogom `rate_lock_timeout`, bez daljih pokušaja); `Http::withHeaders(['User-Agent' => config(...)])->acceptJson()->timeout(…)->connectTimeout(…)->get(BASE_URL.'/search', ['q' => …, 'format' => 'jsonv2', 'countrycodes' => 'me', 'limit' => self::RESULT_LIMIT, 'accept-language' => 'sr-Latn'])`, bez `retry()`. Neuspjeh pokušaja: `ConnectionException` → `connection`; status ≠ 200 → `http_status`; tijelo nije JSON lista (`array_is_list`) → `invalid_body`. Svaki neuspjeh: `Log::warning('nominatim_unavailable', ['reason' => …, 'status' => ?int, 'attempt' => int])` — **bez upita**.
3. Uspjeh: `Cache::put($key, $body, now()->addDays(self::CACHE_TTL_DAYS))` (i prazna lista), pa mapiranje.
4. Mapiranje: stavka sa numeričkim `lat` i `lon` i nepraznim string `display_name` → `new GeocodeCandidate(trim(display_name), (float) lat, (float) lon, 'nominatim')`; ostale se preskaču; najviše `RESULT_LIMIT`.

- [ ] **Step 1: Napiši testove koji padaju** — `beforeEach`: `Log::spy()`; `Sleep::fake(syncWithCarbon: true)`; `$this->freezeTime()`; klijent = `app(NominatimClient::class)`.
  - `it('searches Nominatim with the policy parameters')` — `Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())])`; `search('  Aerodromska 22   Podgorica ')`. `Http::assertSent`: `str_starts_with($r->url(), 'https://nominatim.openstreetmap.org/search?')`, metod `GET`, `$r['q'] === 'Aerodromska 22 Podgorica'`, `$r['format'] === 'jsonv2'`, `$r['countrycodes'] === 'me'`, `$r['limit'] == 5`, `$r['accept-language'] === 'sr-Latn'`, zaglavlje `User-Agent` === `config('voltis.nominatim_user_agent')`, `Accept` === `application/json`.
  - `it('maps jsonv2 items to candidates')` — isti fake → tačno 2 kandidata (pokvarena stavka preskočena); prvi: `label` `22, Aerodromska, Zabjelo, Podgorica, Glavni grad Podgorica, 81000, Crna Gora`, `lat` `42.431993` (float), `lng` `19.277539` (float), `source` `nominatim`.
  - `it('maps the recorded Nominatim answer inside Montenegro')` — fake = sadržaj `tests/Fixtures/sources/nominatim_search.json`; broj kandidata = broj stavki sa `lat`/`lon`/`display_name` (najviše 5); `label` prvog === `display_name` prve stavke; svaki kandidat ima `lat` između 41,8 i 43,6 i `lng` između 18,4 i 20,4 (hvata zamijenjene `lat`/`lon`).
  - `it('caches an answer for 7 days per normalized query')` — `search('Aerodromska 22 Podgorica')` pa `search('  aerodromska 22   PODGORICA')` → `Http::assertSentCount(1)`; `Cache::has(HttpNominatimClient::cacheKey('Aerodromska 22 Podgorica'))`; `$this->travel(7)->days(); $this->travel(1)->minutes();` pa ponovo → `assertSentCount(2)`.
  - `it('caches an empty answer')` — odgovor `[]` → dva poziva vraćaju `[]`; `assertSentCount(1)`; `Log::shouldNotHaveReceived('warning')`.
  - `it('retries twice, then reports the source as unavailable')` — dataset: `'503'` (`Http::response('', 503)` ×3, reason `http_status`), `'429'` (×3, `http_status`), `'pukla veza'` (`Http::fakeSequence()->pushFailedConnection()` ×3, `connection`), `'HTML sa 200'` (`'<html>…</html>'`, 200, `Content-Type: text/html` ×3, `invalid_body`) → `expect(fn () => …)->toThrow(SourceUnavailable::class)`; `Http::assertSentCount(3)`; `Log::shouldHaveReceived('warning')->with('nominatim_unavailable', Mockery::on(fn (array $c) => $c['reason'] === <reason> && ! array_key_exists('query', $c)))`.
  - `it('recovers on the third attempt')` — sekvenca 503, pukla veza, 200 sa `nominatimResponse()` → 2 kandidata, `assertSentCount(3)`.
  - `it('does not cache a failure')` — sekvenca 503, 503, 503, pa 200 → prvi `search` baca, drugi (isti upit) vraća 2 kandidata; `assertSentCount(4)`.
  - `it('sends at most one request per second')` — `$start = now()`; dva različita upita → `assertSentCount(2)` i `$start->diffInMilliseconds(now())` ≥ 1000.
  - `it('gives up when the rate lock stays busy')` — `Http::fake()`; `Cache::lock(HttpNominatimClient::RATE_LOCK, 60)->get()`; `search('Aerodromska 22')` baca `SourceUnavailable`; `Http::assertNothingSent()`; log sa reason `rate_lock_timeout`.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Geocoding/HttpNominatimClientTest.php` → `NotImplemented`.
- [ ] **Step 3: Implementiraj `HttpNominatimClient`** po redosljedu iznad (`final class`; vezivanje u `VoltisServiceProvider` se ne dira).
- [ ] **Step 4: Pokreni — PASS.** (Red `NominatimClient // tok: geocode-sources` u `ContainerTest` od sada pada — briše se u Task 9.)
- [ ] **Step 5: Commit** — `git add app/Services/Sources/Nominatim/HttpNominatimClient.php tests/Feature/Geocoding/GeocodingFixtures.php tests/Feature/Geocoding/HttpNominatimClientTest.php && git commit -m "feat(geocode): Nominatim client with 7-day cache, 1 req/s lock and retries"`

---

### Task 3: `AddressQuery` — raščlanjivanje upita i tekst bez dijakritika

**Files:**
- Create: `app/Services/Geocoding/AddressQuery.php`
- Test: `tests/Feature/Geocoding/AddressQueryTest.php`

**Interfaces:**
- Produces: `final readonly class AddressQuery(string $text, ?string $houseNo, ?string $settlement)`;
  - `static fold(string $value): string` — `mb_strtolower`, pa `č→c`, `ć→c`, `š→s`, `ž→z`, `đ→dj`; ništa drugo (bez `trim`, interpunkcija ostaje).
  - `static foldSql(string $expression): string` — isti rezultat u SQL-u: `replace(replace(lower(translate(<expr>, 'ČĆŠŽčćšž', 'CCSZccsz')), 'đ', 'dj'), 'Đ', 'dj')` (`Đ` posebno jer `lower` pod `C` lokalom ne mijenja ne-ASCII slova). `$expression` je uvijek ime kolone ili `?` iz koda, nikad korisnički tekst.
  - `static parse(string $query, array $knownSettlements): self` — `$knownSettlements` je `list<string>` u izvornom obliku.

Pravila `parse`, redom:
1. `fold($query)`; zarez koji nije između dvije cifre → razmak (`/(?<!\d),|,(?!\d)/u`); podjela na tokene po razmacima.
2. `houseNo` = **posljednji** token koji odgovara `/^(\d+[a-z]?([,\/-]\d+[a-z]?)*|bb)$/u`; izbacuje se iz tokena. Nema ga → `null`.
3. Naselje: poznata naselja poređana po broju riječi pa po dužini (opadajuće); prvo čiji presavijeni tokeni stoje uzastopno među tokenima → `settlement` = izvorni oblik, ti tokeni se izbacuju. Nema → `null`.
4. `text` = preostali tokeni spojeni razmakom (može biti `''`).

- [ ] **Step 1: Napiši testove koji padaju**

```php
use App\Services\Geocoding\AddressQuery;

$known = ['Podgorica', 'Berane', 'Herceg Novi', 'Kolašin', 'Babljak', 'Bar'];

it('parses a free-text address', function (string $query, array $expected) use ($known) {
    $parsed = AddressQuery::parse($query, $known);
    expect([$parsed->text, $parsed->houseNo, $parsed->settlement])->toBe($expected);
})->with([
    'ulica broj grad' => ['Aerodromska 22 Podgorica', ['aerodromska', '22', 'Podgorica']],
    'grad poslije zareza' => ['Aerodromska 22, BERANE', ['aerodromska', '22', 'Berane']],
    'kao u chatu' => ['Dositeja Obradovića 2, Podgorica', ['dositeja obradovica', '2', 'Podgorica']],
    'grad prvi, bez razmaka' => ['Podgorica,Dositeja Obradovića 2', ['dositeja obradovica', '2', 'Podgorica']],
    'grad od dvije riječi' => ['Njegoševa 137 Herceg Novi', ['njegoseva', '137', 'Herceg Novi']],
    'broj sa zarezom' => ['Ronkulska ulica 6,8 Bar', ['ronkulska ulica', '6,8', 'Bar']],
    'selo i broj' => ['Babljak 74', ['', '74', 'Babljak']],
    'bez kvačica i broja' => ['Zeljeznicka stanica, KOLASIN', ['zeljeznicka stanica', null, 'Kolašin']],
    'đ u dj' => ['Avda Međedovića', ['avda medjedovica', null, null]],
    'Bar nije u Barska' => ['Barska 5', ['barska', '5', null]],
    'broj u imenu ulice' => ['13. jula 5', ['13. jula', '5', null]],
    'bb' => ['Trg Nezavisnosti bb', ['trg nezavisnosti', 'bb', null]],
    'prazno' => ['   ', ['', null, null]],
]);

it('folds the same way in PHP and in Postgres', function (string $value, string $folded) {
    expect(AddressQuery::fold($value))->toBe($folded)
        ->and(DB::scalar('select '.AddressQuery::foldSql('?::text'), [$value]))->toBe($folded);
})->with([
    ['Željeznička stanica, Kolašin', 'zeljeznicka stanica, kolasin'],
    ['Avda Međedovića', 'avda medjedovica'],
    ['ĐURĐEVIĆA', 'djurdjevica'],
    ['Ćirila i Metodija 6,8', 'cirila i metodija 6,8'],
]);
```

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Geocoding/AddressQueryTest.php` → klasa ne postoji.
- [ ] **Step 3: Implementiraj `AddressQuery`** po pravilima iznad (PHPDoc sa array shape-om za `$knownSettlements`).
- [ ] **Step 4: Pokreni — PASS** (13 + 4 slučaja).
- [ ] **Step 5: Commit** — `git add app/Services/Geocoding/AddressQuery.php tests/Feature/Geocoding/AddressQueryTest.php && git commit -m "feat(geocode): parse address queries and fold diacritics"`

---

### Task 4: `LocalFirstGeocoder` — `addresses` → `streets` → Nominatim

**Files:**
- Modify: `app/Services/Geocoding/LocalFirstGeocoder.php` (prazna implementacija iz Faze A)
- Modify: `tests/Feature/Geocoding/GeocodingFixtures.php` (dodaje upis uzorka)
- Test: `tests/Feature/Geocoding/LocalFirstGeocoderTest.php`

**Interfaces:**
- Consumes: `AddressQuery` (Task 3); `NominatimClient` (Task 2, kroz konstruktor: `public function __construct(private NominatimClient $nominatim)`); `Geo::point`, `Geo::fromGeoJson`, `Geo::multi` (Faza A Task 4).
- Produces: `search(string $query): array` (`list<GeocodeCandidate>`, najviše 5, bez duplih `label`; `SourceUnavailable` iz Nominatim-a prolazi dalje). Konstante `MIN_WORD_SIMILARITY = 0.6`, `MAX_CANDIDATES = 5`.
- Produces (testovi): `GeocodingFixtures::address(string $label, string $settlement, string $street, ?string $houseNo, float $lat, float $lng): void`, `GeocodingFixtures::street(int $id, string $name, array $parts): void` (`$parts` = lista linija `[[lng, lat], …]` → `Geo::multi(Geo::fromGeoJson(['type' => 'MultiLineString', 'coordinates' => $parts]))`), oba sa `source = 'emapa'`, `fetched_at = now()`; `GeocodingFixtures::sample(): void` upisuje tačno tabelu ispod (stvarni podaci iz `storage/app/emapa`; ulice skraćene na prvu i posljednju tačku svakog dijela).

| # | label | settlement / street / house_no | lat, lng |
|---|---|---|---|
| A1 | Podgorica, Aerodromska 22 | Podgorica / Aerodromska / 22 | 42.431993, 19.277539 |
| A2 | Berane, Aerodromska 22 | Berane / Aerodromska / 22 | 42.848118, 19.861803 |
| A3 | Berane, Aerodromska 2 | Berane / Aerodromska / 2 | 42.849575, 19.862318 |
| A4 | Podgorica, Dositeja Obradovića 2 | Podgorica / Dositeja Obradovića / 2 | 42.43233, 19.276735 |
| A5 | Podgorica, Dositeja Obradovića 30 | Podgorica / Dositeja Obradovića / 30 | 42.42957, 19.275272 |
| A6 | Babljak 74 | Babljak / Babljak / 74 | 42.830535, 19.513687 |
| A7 | Trg Nezavisnosti, Podgorica | Podgorica / Trg Nezavisnosti / null | 42.441293, 19.262898 |
| A8 | Željeznička stanica, Kolašin | Kolašin / Željeznička stanica / null | 42.819643, 19.537082 |
| A9 | Herceg Novi, Njegoseva 18 | Herceg Novi / Njegoseva / 18 | 42.42721, 18.556425 |

| # | id | name | dijelovi `[lng, lat]` |
|---|---|---|---|
| S1 | 100171029 | Aerodromska | `[[19.86255696, 42.84968933], [19.86156365, 42.84675023]]` |
| S2 | 100145425 | Avda Međedovića | `[[19.27793517, 42.43512354], [19.27841457, 42.43514461]]` |
| S3 | 100392447 | Aerodromska | `[[19.27862026, 42.43113578], [19.2759635, 42.4334944]]`, `[[19.27596351, 42.43349439], [19.27683946, 42.43498419]]`, `[[19.27862038, 42.43113566], [19.27971254, 42.43175035]]` |
| S4 | 100392529 | Dositeja Obradovića | `[[19.27532685, 42.42959812], [19.27733642, 42.43244521]]` |
| S5 | 31187434615659 | Avda Međedovića | `[[19.2822347, 42.4348971], [19.281751, 42.4338112]]`, `[[19.2823094, 42.4353356], [19.2814938, 42.4338481]]` |

Pravila `search` (`q = AddressQuery::parse($query, <distinct settlement iz addresses>)`):
1. `text === ''` i `houseNo === null` → `nominatim->search($query)`.
2. `text === ''`, `houseNo` i `settlement` postoje → adrese sa `settlement = S`, `street = S` i brojem `houseNo`; ima ih → vrati; inače Nominatim. `text === ''` bez naselja → Nominatim.
3. `houseNo` postoji → **adrese**: `lower(replace(house_no, ' ', '')) = houseNo` i `word_similarity(text, foldSql("settlement || ' ' || street")) >= MIN_WORD_SIMILARITY`. Ima ih → vrati. Inače **ulice**(text). Ima ih → vrati. Inače Nominatim.
4. Bez `houseNo` → adrese sa `house_no` `null` ili praznim (imenovana mjesta: trgovi, stanica, pošta) po istoj sličnosti, pa **ulice**(text), spojeno tim redom. Ima ih → vrati; inače Nominatim.
5. **Ulice**(text): najviše 20 redova sa `word_similarity(text, foldSql('name')) >= MIN_WORD_SIMILARITY`; tek za njih tačka `ST_ClosestPoint(geom, ST_Centroid(geom))` i naselje najbliže adrese (`order by addresses.point <-> tačka limit 1`); oznaka `"<naselje>, <name>"` (bez adrese: samo `name`).
6. Redosljed: adrese po (`settlement = q.settlement` prvo, `score` opadajuće, `label` rastuće); ulice po (naselje = `q.settlement` prvo, `score` opadajuće, `name`, `id`). Bez duplih `label` (prvi ostaje), najviše `MAX_CANDIDATES`. `lat`/`lng` kao `float` (ulice zaokružene na 6 decimala). Lokalni kandidati imaju `source = 'emapa'`.

- [ ] **Step 1: Napiši testove koji padaju** — `beforeEach`: `GeocodingFixtures::sample()`; `$this->nominatim = $this->mock(NominatimClient::class)`; geocoder = `app(Geocoder::class)`. Za lokalne slučajeve `$this->nominatim->shouldNotReceive('search')`. Pomoćna `labels(array $candidates): array`.
  - `it('finds an address with a house number')` — dataset → očekivane oznake tačnim redom:
    - `'Aerodromska 22 Podgorica'` → `['Podgorica, Aerodromska 22', 'Berane, Aerodromska 22']`
    - `'aerodromska 22, berane'` → `['Berane, Aerodromska 22', 'Podgorica, Aerodromska 22']`
    - `'Aerodromska 22'` → `['Berane, Aerodromska 22', 'Podgorica, Aerodromska 22']`
    - `'Aerodromska 2 Berane'` → `['Berane, Aerodromska 2']`
    - `'Dositeja Obradovica 2'` → `['Podgorica, Dositeja Obradovića 2']`
    - `'Babljak 74'` → `['Babljak 74']`
    - `'Njegoševa 18 Herceg Novi'` → `['Herceg Novi, Njegoseva 18']`
  - `it('returns the exact eMapa point and source')` — `'Aerodromska 22 Podgorica'` → prvi kandidat `lat` `42.431993`, `lng` `19.277539` (float, `toBe`), `source` `emapa`.
  - `it('finds named places without a number')` — `'zeljeznicka stanica kolasin'` → `['Željeznička stanica, Kolašin']`; `'Trg Nezavisnosti'` → `['Trg Nezavisnosti, Podgorica']`.
  - `it('falls back to the street when the house number does not exist')` — `'Aerodromska 23 Podgorica'` → `['Podgorica, Aerodromska', 'Berane, Aerodromska']`; tačka prvog leži na S3: `DB::scalar('select ST_Distance(geom, ST_SetSRID(ST_MakePoint(?, ?), 4326)) from streets where id = 100392447', [$c->lng, $c->lat])` < 1e-6.
  - `it('gives one candidate for a street split into segments')` — `'Avda Medjedovica'` → tačno `['Podgorica, Avda Međedovića']`; `lat` 42,435134 ± 1e-6, `lng` 19,278175 ± 1e-6 (sredina S2).
  - `it('asks Nominatim only when nothing is found locally')` — `$this->nominatim->shouldReceive('search')->once()->with('Vuka Karadžića 5 Podgorica')->andReturn([new GeocodeCandidate('Vuka Karadžića 5, Podgorica, Crna Gora', 42.44, 19.25, 'nominatim')])` → rezultat je taj jedan kandidat.
  - `it('sends a bare settlement to Nominatim')` — `'Kolašin'` → `search('Kolašin')` pozvan jednom (vraća `[]`), rezultat `[]`.
  - `it('uses Nominatim when the eMapa tables are empty')` — `DB::table('addresses')->delete(); DB::table('streets')->delete();` → `'Aerodromska 22 Podgorica'` ide u Nominatim (jednom).
  - `it('lets SourceUnavailable through when nothing is local')` — Nominatim baca `new SourceUnavailable('nominatim', 'http_status')` → `search('Vuka Karadžića 5 Podgorica')` baca `SourceUnavailable`.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Geocoding/LocalFirstGeocoderTest.php` → `NotImplemented`.
- [ ] **Step 3: Implementiraj `LocalFirstGeocoder::search`** po pravilima iznad (upiti kroz query builder sa vezanim parametrima; `foldSql` samo nad izrazima od kolona, korisnički tekst ide kao vezani parametar).
- [ ] **Step 4: Pokreni — PASS**; pa `php artisan test --compact tests/Feature/Geocoding` → sve PASS. (Red `Geocoder // tok: geocode-sources` u `ContainerTest` od sada pada — briše se u Task 9.)
- [ ] **Step 5: Commit** — `git add app/Services/Geocoding/LocalFirstGeocoder.php tests/Feature/Geocoding/GeocodingFixtures.php tests/Feature/Geocoding/LocalFirstGeocoderTest.php && git commit -m "feat(geocode): local-first geocoder over eMapa addresses and streets"`

---

### Task 5: `GET /api/geocode`

**Files:**
- Modify: `app/Http/Controllers/Api/Geocode/GeocodeController.php`
- Modify: `routes/api/geocode.php` (samo ako ruta ne pokazuje na `__invoke`; ime, putanja i middleware ostaju)
- Test: `tests/Feature/Geocoding/GeocodeEndpointTest.php`

**Interfaces:**
- Consumes: `Geocoder` (Task 4), `Sources::collect(array $srcKeys): array` (Faza A Task 5).
- Produces: `GeocodeController::__invoke(Request $request, Geocoder $geocoder): JsonResponse`:
  - 200: `{"candidates": [{label, lat, lng, source}], "sources": {…}}` — `sources` = `Sources::collect(<jedinstveni source iz candidates>)`, uvijek objekat (`(object) []` kad je prazno).
  - 422: `$request->validate(['q' => ['required', 'string', 'min:3', 'max:200']], [], ['q' => 'adresa'])`.
  - 503 (uhvaćen `SourceUnavailable`): `{"message": "Pretraga adrese trenutno ne radi. Pokušaj ponovo za minut ili pronađi krov pomjeranjem mape."}`.

- [ ] **Step 1: Napiši testove koji padaju** (`$this->getJson(route('api.geocode', ['q' => …]))`):
  - `it('answers from eMapa without calling Nominatim')` — `GeocodingFixtures::sample()`; `q=Aerodromska 22 Podgorica` → 200; `candidates.0` === `['label' => 'Podgorica, Aerodromska 22', 'lat' => 42.431993, 'lng' => 19.277539, 'source' => 'emapa']`; `sources` ima tačno ključ `emapa` i on je `Sources::info('emapa')`; `Http::assertNothingSent()`.
  - `it('falls back to Nominatim')` — prazne tabele; `Http::fake(['nominatim.openstreetmap.org/*' => Http::response(GeocodingFixtures::nominatimResponse())])` → 200; 2 kandidata sa `source` `nominatim`; `sources` ima tačno ključ `nominatim`.
  - `it('returns an empty list when the address is nowhere')` — Nominatim vraća `[]` → 200; `candidates` `[]`; sirovi sadržaj odgovora sadrži `"sources":{}`.
  - `it('says so when Nominatim is down and nothing is local')` — Nominatim 503 (svi pokušaji; `Sleep::fake(syncWithCarbon: true)`, `freezeTime()`) → 503 i `message` tačno kao u Interfaces.
  - `it('still answers locally when Nominatim is down')` — `sample()` + Nominatim 503 → `q=Babljak 74` → 200 sa `Babljak 74`; `Http::assertNothingSent()`.
  - `it('validates the query')` — dataset `q` = bez parametra, `'ab'`, `str_repeat('a', 201)` → 422, `assertJsonValidationErrors(['q'])`, poruka za `q` sadrži `adresa`.
  - `it('throttles at 30 searches a minute per IP')` — Nominatim vraća `[]`; 30 zahtjeva `q=Nepostojeća 1` → svi 200; 31. → 429.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Geocoding/GeocodeEndpointTest.php` → 501.
- [ ] **Step 3: Implementiraj `GeocodeController::__invoke`** po Interfaces.
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add app/Http/Controllers/Api/Geocode/GeocodeController.php routes/api/geocode.php tests/Feature/Geocoding/GeocodeEndpointTest.php && git commit -m "feat(geocode): GET /api/geocode with eMapa-first candidates and sources"`

---

### Task 6: `GET /api/parameters`

**Files:**
- Modify: `app/Http/Controllers/Api/Sources/ParametersController.php`
- Modify: `routes/api/geocode.php` (samo ako `api.parameters` ne pokazuje na `__invoke`; ime, putanja i middleware ostaju)
- Test: `tests/Feature/Geocoding/ParametersEndpointTest.php`

**Interfaces:**
- Consumes: `Parameters::all(): Collection<ParameterValue>`, `ParameterValue` (polja i `toSourceInfo()`), `ParametersSeeder` (Faza A Task 5–6).
- Produces: `ParametersController::__invoke(Parameters $parameters): JsonResponse` → `{"parameters": [{key, value, unit, valid_from, valid_to, source}]}`: iz `all()` samo redovi važeći danas (`validFrom ≤ danas`, `validTo` `null` ili ≥ danas; ako ih ima više za isti ključ, najkasniji `validFrom` — isto pravilo kao `Parameters::get` u Fazi A; ako `all()` to već radi, filter ništa ne mijenja), sortirano po `key`; `source` = `toSourceInfo()`. Bez prijave i bez throttle-a (Faza A Task 9).

- [ ] **Step 1: Napiši testove koji padaju** — `beforeEach`: `$this->seed(ParametersSeeder::class)`.
  - `it('lists every current parameter with its source')` — `$this->travelTo(CarbonImmutable::parse('2026-12-04 10:00', config('voltis.timezone')))`; `getJson(route('api.parameters'))` → 200; broj stavki = `DB::table('parameters')->distinct()->count('key')` (46 po Fazi A Task 6; redova u tabeli je 60); ključevi sortirani rastuće, prvi `albedo`; stavka `system_loss`: `value` `toEqual(0.14)`, `unit` `fraction`, `source.needs_source` `false`, `source.label` neprazan; `price_per_kwp`: `value` `toEqual(1300)`, `source.needs_source` `false`; `energy_price_vt`: `value` `toEqual(0.052424)`, `source.url` `https://www.epcg.com/cijene`, `source.needs_source` `false`; `assumed_building_height`: `value` `toEqual(6)`, `source.needs_source` `true` (jedina takva stavka); `network_losses_fee_vt` `toEqual(0.01913)` i `network_losses_fee_nt` `toEqual(0.009565)` postoje, `network_losses_fee` ne postoji; svaka stavka ima tačno ključeve `key, value, unit, valid_from, valid_to, source` i `source` tačno `label, url, date, needs_source`.
  - `it('returns only the value valid today')` — upiši `price_per_kwp` sa `valid_from` `2025-01-01`, `valid_to` `2025-12-31`, `value` 1200, `source_label` `stara cijena`, `needs_source` `false` → i dalje jedna stavka `price_per_kwp`, `value` 1300. Seed ima tri reda `network_fee_vt` (2026, 2027, 2028, svi bez `valid_to`): na `travelTo` 2026-12-04 jedna stavka `network_fee_vt` sa `value` 0.039178 i `valid_from` `2026-01-01`, na 2027-01-03 jedna stavka sa 0.034534 i `valid_from` `2027-01-01`; broj stavki oba dana 46.
  - `it('is public')` — bez prijave → 200.
- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Geocoding/ParametersEndpointTest.php` → 501.
- [ ] **Step 3: Implementiraj `ParametersController::__invoke`**
- [ ] **Step 4: Pokreni — PASS**
- [ ] **Step 5: Commit** — `git add app/Http/Controllers/Api/Sources/ParametersController.php routes/api/geocode.php tests/Feature/Geocoding/ParametersEndpointTest.php && git commit -m "feat(sources): GET /api/parameters with current values and sources"`

---

### Task 7: Redovi parametara za prikaz

**Files:**
- Create: `resources/js/features/sources/parameter-rows.ts`
- Test: `resources/js/features/sources/parameter-rows.test.ts`

**Interfaces:**
- Consumes: `ParametersResponse` (`@/types/contracts`), `formatNumber(value: number, decimals?: number): string` (`@/lib/format`).
- Produces:
  - `type ParameterItem = ParametersResponse['parameters'][number]`
  - `type ParameterRow = { id: string; label: string; keys: string[]; value: string | null; sourceLabel: string; sourceUrl: string | null; date: string | null; needsSource: boolean }` — `date` je ISO iz izvora (formatira komponenta); `value: null` = „—".
  - `formatParameterNumber(value: number, maxDecimals = 4): string` — `formatNumber(round(value, d), d)`, gdje je `d` najmanji broj iz 0…`maxDecimals` za koji je `round(value, d) === round(value, maxDecimals)` (14,000000000000002 → „14"; 0,739 → „0,739"; 14,2857 sa `maxDecimals = 2` → „14,29").
  - `buildParameterRows(items: ParameterItem[]): ParameterRow[]`.

Specifikacija reda: `{ id, label, keys, scale?, join?, prefix?, itemSuffix?, suffix? }`. Vrijednost = `prefix` + svaki ključ kao `formatParameterNumber(value × scale, scale === 100 ? 2 : 4) + itemSuffix`, spojeno sa `join`, + `suffix`. Bilo koja vrijednost `null` → `value: null`. Red postoji samo kad su svi njegovi ključevi u odgovoru; inače njegovi prisutni ključevi idu u rezervne redove. `needsSource` = bilo koji ključ ima `needs_source`. `sourceLabel` = jedinstvene oznake izvora ključeva spojene sa `' · '`, a oznaka koja počinje sa `SPEC` → `naše pravilo`. `sourceUrl` = URL prvog ključa ako počinje sa `http://` ili `https://`, inače `null`. `date` = `source.date` prvog ključa. Redosljed: redovi iz tabele tim redom, pa rezervni redovi po `key` (`id` = `label` = ključ, vrijednost `formatParameterNumber(value)` + `' ' + unit` osim za `unit` `null`/`fraction`).

Tabela (`%` znači `scale: 100, itemSuffix: ' %'`):

| id | label | keys | prikaz |
|---|---|---|---|
| system_loss | Gubici sistema | system_loss | % |
| albedo | Albedo tla | albedo | broj |
| calibration_k | Granice faktora k | calibration_k_min, calibration_k_max | `join: '–'` |
| calibration_window | Prozor kalibracije | calibration_min_days, calibration_max_days | `join: '–', suffix: ' dana'` |
| price_per_kwp | Cijena sistema po kWp | price_per_kwp | `prefix: 'oko ', suffix: ' €'` |
| emission_factor | Emisioni faktor | emission_factor_ifi | `suffix: ' kg/kWh'` |
| usable_factor | Iskoristiv dio krova | usable_factor | % |
| panel_wp_per_m2 | Snaga panela po m² | panel_wp_per_m2 | `suffix: ' Wp/m²'` |
| energy_price | Tarife VT/NT za 2026. | energy_price_vt, energy_price_nt | `join: ' / ', suffix: ' €/kWh'` |
| consumption_nt_share | Udio potrošnje po nižoj tarifi | consumption_nt_share | % |
| discount | Popusti na struju | discount_rate_a, discount_rate_b | %, `join: ' i '` |
| discount_max_kwh_period | Popusti važe do potrošnje | discount_max_kwh_period | `suffix: ' kWh po obračunskom periodu'` |
| network_fee | Mrežarina VT/NT | network_fee_vt, network_fee_nt | `join: ' / ', suffix: ' €/kWh'` |
| network_losses_fee | Naknada za gubitke u mreži VT/NT | network_losses_fee_vt, network_losses_fee_nt | `join: ' / ', suffix: ' €/kWh'` |
| oie_fee | Naknada za obnovljive izvore | oie_fee | `suffix: ' €/kWh'` |
| oie_free_kwh_month | Potrošnja bez naknade za obnovljive izvore | oie_free_kwh_month | `suffix: ' kWh mjesečno'` |
| fixed_fee_monthly | Fiksna naknada (do 8 / 16 / 34,5 kW) | fixed_fee_monthly_le_8kw, fixed_fee_monthly_le_16kw, fixed_fee_monthly_le_34_5kw | `join: ' / ', suffix: ' € mjesečno'` |
| vat_rate | PDV na struju | vat_rate | % |
| nt_share_sunday | Nedjelja po nižoj tarifi (udio proizvodnje) | nt_share_sunday | % |
| net_billing_discount | Umanjenje viška kod neto obračuna | net_billing_discount | % |
| simplified_max_kw | Granica pojednostavljenog priključenja i neto mjerenja | simplified_max_kw | `suffix: ' kW'` |
| prosumer_max_kw | Gornja granica neto obračuna | prosumer_max_kw | `suffix: ' kW'` |
| cedis_decision_days | Rok za odluku CEDIS-a | cedis_decision_days | `suffix: ' dana'` |
| gamma_pdc | Pad snage panela po stepenu | gamma_pdc | `scale: 100, itemSuffix: ' %/°C'` |
| faiman_u0 | Hlađenje panela, U₀ (Faiman) | faiman_u0 | `suffix: ' W/m²K'` |
| faiman_u1 | Hlađenje panela vjetrom, U₁ (Faiman) | faiman_u1 | `suffix: ' W·s/m³K'` |
| floor_height | Visina sprata | floor_height | `suffix: ' m'` |
| assumed_building_height | Pretpostavljena visina zgrade | assumed_building_height | `suffix: ' m'` |
| default_tilt_sloped | Podrazumijevani nagib kosog krova | default_tilt_sloped | `suffix: '°'` |
| neighbor_radius | Poluprečnik za susjedne zgrade | neighbor_radius | `suffix: ' m'` |
| orientation_yield_optimum | Prinos po kWp, optimalan nagib i strana | orientation_yield_optimum | `suffix: ' kWh/kWp'` |
| orientation_yield_south_30 | Prinos po kWp, jug, nagib 30° | orientation_yield_south_30 | `suffix: ' kWh/kWp'` |
| orientation_yield_southeast_30 | Prinos po kWp, jugoistok, nagib 30° | orientation_yield_southeast_30 | `suffix: ' kWh/kWp'` |
| orientation_yield_southwest_30 | Prinos po kWp, jugozapad, nagib 30° | orientation_yield_southwest_30 | `suffix: ' kWh/kWp'` |
| orientation_yield_east_30 | Prinos po kWp, istok, nagib 30° | orientation_yield_east_30 | `suffix: ' kWh/kWp'` |
| orientation_yield_west_30 | Prinos po kWp, zapad, nagib 30° | orientation_yield_west_30 | `suffix: ' kWh/kWp'` |
| orientation_yield_north_30 | Prinos po kWp, sjever, nagib 30° | orientation_yield_north_30 | `suffix: ' kWh/kWp'` |
| orientation_yield_flat_0 | Prinos po kWp, ravan krov | orientation_yield_flat_0 | `suffix: ' kWh/kWp'` |

Tabela pokriva tačno 46 ključeva Faze A Task 6 (38 redova); nijedan ključ Faze A ne ide u rezervni red. Nazivi pragova prate odluku P3: 50 kW je gornja granica neto obračuna (iznad je komercijalna šema, van obima Voltisa), ne zakonsko ograničenje snage kupca-proizvođača.

- [ ] **Step 1: Napiši testove koji padaju** — pomoćna `item(key, value, unit, source?)` (podrazumijevani izvor `{label: 'PVGIS 5.3', url: 'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en', date: '2026-11-26', needs_source: false}`); `row(id)` traži red po `id`.
  - `it('formats single values like the design')` — `system_loss` 0.14 → `value` `'14 %'`, `sourceLabel` `'PVGIS 5.3'`, `sourceUrl` = URL, `date` `'2026-11-26'`, `needsSource` `false`; `albedo` 0.2 → `'0,2'`; `price_per_kwp` 1300 (`needs_source: false`) → `'oko 1.300 €'`, `needsSource` `false`; `assumed_building_height` 6 (`needs_source: true`) → `'6 m'`, `needsSource` `true`; `emission_factor_ifi` 0.739 → `'0,739 kg/kWh'`; `nt_share_sunday` 0.142857 → `'14,29 %'`; `gamma_pdc` -0.0029 → odgovara `/^[-−]0,29 %\/°C$/`; `prosumer_max_kw` 50 → `label` `'Gornja granica neto obračuna'`, `value` `'50 kW'`.
  - `it('joins pairs into one row')` — `calibration_k_min` 0.6 + `calibration_k_max` 1.1 sa izvorom `{label: 'SPEC §6.5', url: 'docs/SPEC.md', date: '2026-12-04', needs_source: false}` → `value` `'0,6–1,1'`, `sourceLabel` `'naše pravilo'`, `sourceUrl` `null`, `keys` `['calibration_k_min', 'calibration_k_max']`; `calibration_min_days` 14 + `calibration_max_days` 30 → `'14–30 dana'`; `discount_rate_a` 0.38 (`needs_source: false`) + `discount_rate_b` 0.215 (`needs_source: true`) → `'38 % i 21,5 %'`, `needsSource` `true`.
  - `it('shows a missing value as null and marks it unconfirmed')` — podaci testa, ne seed (P5): `energy_price_vt` `null` + `energy_price_nt` 0.1 (oba `needs_source: true`, izvor `EPCG cjenovnik`) → `value` `null`, `needsSource` `true`, `sourceLabel` `'EPCG cjenovnik'`.
  - `it('groups the fixed fee by connection power')` — `fixed_fee_monthly_le_8kw` 0.6916, `fixed_fee_monthly_le_16kw` 1.3832, `fixed_fee_monthly_le_34_5kw` 2.9824 (svi `needs_source: false`) → jedan red `fixed_fee_monthly`, `value` `'0,6916 / 1,3832 / 2,9824 € mjesečno'`, `keys` tim redom, `needsSource` `false`; nema reda sa `id` `fixed_fee_monthly_le_8kw`.
  - `it('formats limits and orientation yields')` — `oie_free_kwh_month` 300 → `'300 kWh mjesečno'`; `discount_max_kwh_period` 500 → `'500 kWh po obračunskom periodu'`; `orientation_yield_optimum` 1411 → `'1.411 kWh/kWp'`, `label` `'Prinos po kWp, optimalan nagib i strana'`; `orientation_yield_north_30` 767 → `'767 kWh/kWp'`; `vat_rate` `null` → `value` `null`, `label` `'PDV na struju'`; `consumption_nt_share` `null` → `label` `'Udio potrošnje po nižoj tarifi'`.
  - `it('joins different source labels')` — `network_fee_vt` (izvor `REGAGEN`) + `network_fee_nt` (izvor `REGAGEN odluka 2026`) → `sourceLabel` `'REGAGEN · REGAGEN odluka 2026'`; `network_losses_fee_vt` 0.01913 + `network_losses_fee_nt` 0.009565 (oba izvor `REGAGEN`) → jedan red `network_losses_fee`, `value` `'0,0191 / 0,0096 €/kWh'`, `sourceLabel` `'REGAGEN'`.
  - `it('never hides a parameter')` — samo `calibration_k_min` 0.6 (bez para) i nepoznat `emapa.hs.g` (`value` `null`, `unit` `null`, `needs_source: true`) → nema reda `calibration_k`; red `calibration_k_min` sa `label` `'calibration_k_min'` i `value` `'0,6'`; red `emapa.hs.g` sa `value` `null`, `needsSource` `true`; rezervni redovi su posljednji, po ključu.
  - `it('keeps the design order')` — ulaz obrnutim redom (`discount_rate_b`, `discount_rate_a`, `albedo`, `system_loss`) → `id`-jevi `['system_loss', 'albedo', 'discount']`.
  - `it('covers every key of the parameters fixture exactly once')` — `buildParameterRows(fixture.parameters)` (uvoz `@/fixtures/parameters.json`) → spojeni `keys` svih redova, sortirani, jednaki sortiranim ključevima primjera (bez duplikata); `fixture.parameters` ima 46 stavki.
  - `it('gives every fixture key a Montenegrin label')` — isti ulaz → nijedan red nije rezervni: za svaki red `keys` ne sadrži `label` i `label` ne odgovara `/^[a-z0-9_.]+$/` (hvata sirov engleski ključ u UI-ju, nalaz M18); broj redova 38.
- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/sources/parameter-rows.test.ts` → modul ne postoji.
- [ ] **Step 3: Implementiraj `parameter-rows.ts`** (tabela kao `const ROW_SPECS` u istom fajlu).
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check` prolazi.
- [ ] **Step 5: Commit** — `git add resources/js/features/sources/parameter-rows.ts resources/js/features/sources/parameter-rows.test.ts && git commit -m "feat(sources): group and format parameters for display"`

---

### Task 8: Stranica `/izvori`

**Files:**
- Create: `resources/js/features/sources/use-parameters.ts`, `resources/js/features/sources/parameters-card.tsx`, `resources/js/features/sources/parameter-status.tsx`, `resources/js/features/sources/data-sources.ts`, `resources/js/features/sources/source-cards.tsx`, `resources/js/features/sources/sources-page.tsx`
- Modify: `resources/js/pages/sources/index.tsx` (ljuštura Faze A)
- Test: `resources/js/features/sources/sources-page.test.tsx`

**Interfaces:**
- Consumes: `buildParameterRows`, `ParameterRow` (Task 7); `apiGet<T>(path)`, `ApiError` (`@/lib/api`); `formatDate(iso)` (`@/lib/format`); `ParametersResponse`; shadcn `Button`, `Skeleton`; Wayfinder funkcija za `api.parameters` ili `'/api/parameters'` (Task 1 Step 5).
- Produces:
  - `useParameters(): { status: 'loading' | 'ready' | 'error'; rows: ParameterRow[]; reload: () => void }` — `apiGet<ParametersResponse>(…)` pri montiranju i na `reload`; greška bilo koje vrste → `error`.
  - `<ParameterStatus needsSource: boolean />` — `potvrđeno` (kvačica, `muted` pozadina, `muted-foreground`) ili `nepotvrđeno` (trougao upozorenja, `warning-soft` pozadina, `warning` tekst, isprekidan okvir `sun-400`), kao u `izvori-1440.png`; tekst uvijek vidljiv (ne samo boja).
  - `DATA_SOURCES: { name: string; use: string; cadence: string }[]` i `ATTRIBUTIONS: string[]` u `data-sources.ts` (ako layout Faze A izvozi niz atribucija, `ATTRIBUTIONS` je njegov re-export).
  - `<SourcesPage />` (`sources-page.tsx`) — cijeli sadržaj stranice, bez layout-a i `<Head>` (da test ne treba Inertia kontekst).
  - `pages/sources/index.tsx`: `<Head title="Izvori i parametri" />` + `<SourcesPage />`; layout ostaje kako ga ljuštura Faze A postavlja.

Tekst (tačno):
- nadnaslov (mono, verzal): `Izvori i parametri`; naslov (display): `Odakle dolazi svaki broj`; uvod: `Nijedna tarifa, cijena ni faktor nije upisan u kod. Vrijednosti koje tim još nije potvrdio nose oznaku „nepotvrđeno“.`
- kartica 1: naslov `Parametri proračuna`, desno mono `GET /api/parameters`; kolone `Parametar`, `Vrijednost`, `Izvor`, `Datum`, `Stanje`; prazna vrijednost/datum `—`; izvor sa URL-om je link (`target="_blank"`, `rel="noopener noreferrer"`, ikonica spoljnog linka, `sr-only` „(otvara se u novom prozoru)").
- učitavanje: 5 redova `Skeleton` u kartici 1 (`data-testid="parameters-loading"`, `motion-reduce:animate-none`).
- greška (stil poruke greške iz `ds-komponente.png`): naslov `Parametri trenutno nijesu dostupni`, tekst `Server nije vratio listu parametara. Ništa ne izmišljamo — pokušaj ponovo za nekoliko trenutaka.`, dugme `Pokušaj ponovo` → `reload`.
- kartica 2 `Izvori podataka` (`DATA_SOURCES`, tim redom):

| name | use | cadence |
|---|---|---|
| PVGIS 5.3 (EU JRC) | godišnja i mjesečna proizvodnja, horizont terena | klimatski prosjek 2005–2023 |
| Open-Meteo Forecast | zračenje, temperatura i vjetar po satima | svakog sata |
| Open-Meteo Satellite Radiation | izmjereno zračenje po satima | svakog sata, kasni oko 20 min |
| Overture Maps (buildings) | obrisi i visine zgrada na mapi | po uvozu |
| eMapa (TELETEH DOO) | objekti, parcele i adrese | na klik; adrese: uvoz 4.12.2026. |
| OpenFreeMap | podloga mape | statično |
| AWS Terrain Tiles (EU-DEM) | 3D teren i sjenčenje reljefa | statično |
| Nominatim (OpenStreetMap) | rezervno geokodiranje adrese | po upitu |
| Zakon o OIE 82/24 · CEDIS 153-DEV · Zakon o izgradnji objekata 114/26 | pravila ekspertnog sistema i obrasci | kad se propis promijeni |

- kartica 3 `Atribucije` (`ATTRIBUTIONS`, tim redom): `© OpenStreetMap contributors (ODbL) · Overture Maps Foundation (buildings)`; `OpenFreeMap (podloga)`; `Terrain: Europe terrain data produced using Copernicus data and information funded by the European Union – EU-DEM layers; Mapzen / AWS Terrain Tiles`; `Weather data by Open-Meteo.com (CC BY 4.0)`; `PVGIS © European Union (EU JRC)`; `© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore`; `CEDIS Procedura 153-DEV; Zakon o OIE (Sl. list CG 82/24); Zakon o izgradnji objekata (114/26)`.

Izgled: sadržaj `max-w-[1120px] mx-auto`, bočno `px-4` (telefon) / `px-8`; kartice `bg-card`, okvir `border`, radijus `radius-lg`; zaglavlje tabele `bg-muted`, mono verzal `text-xs`; vrijednosti i datumi mono. **Jedan DOM za oba ekrana:** kartica 1 je jedna `<table>` (sa `sr-only` `<caption>Parametri proračuna</caption>`); ispod `md` zaglavlje je skriveno, a svaki red je kartica kao u `izvori-390.png` (naziv + stanje u prvom redu, vrijednost, pa „izvor · datum") preko `max-md:` klasa. Kartica 2 isto: tri kolone od `md`, ispod složeno.

- [ ] **Step 1: Napiši testove koji padaju** — `vi.mock('@/lib/api', async (orig) => ({ ...(await orig()), apiGet: vi.fn() }))`; podaci = `{ parameters: [system_loss 0.14 (izvor PVGIS 5.3 sa https URL-om, 2026-11-26), assumed_building_height 6 (needs_source: true, izvor 'Pretpostavka P+1', url null, date '2026-12-04' — podaci testa), calibration_k_min 0.6 i calibration_k_max 1.1 (izvor 'SPEC §6.5', url 'docs/SPEC.md')] }`. jest-dom matcheri, `cleanup` poslije svakog testa i jsdom dodaci dolaze iz `resources/js/test/setup.ts` Faze A (tok ne pravi svoje); `getBy*`, `queryBy*`, `fireEvent` i `within` iz `@testing-library/react`.
  - `it('shows a skeleton while loading')` — `apiGet` vraća promise koji se ne završava → `getByTestId('parameters-loading')`, `getByText('Odakle dolazi svaki broj')`.
  - `it('renders parameter rows with value, source, date and status')` — `apiGet` razriješen → `await findByText('Gubici sistema')`; `getByText('14 %')`, `getByText('6 m')`, `getByText('0,6–1,1')`; `getAllByText('nepotvrđeno')` dužine 1, `getAllByText('potvrđeno')` dužine 2; `within(getByRole('table', { name: 'Parametri proračuna' })).getAllByRole('row')` dužine 4 (zaglavlje + 3 reda); `apiGet` pozvan jednom sa putanjom koja se završava na `/api/parameters`.
  - `it('links only real web sources')` — `getByRole('link', { name: /PVGIS 5\.3/ })` ima `href` = URL i `target` `_blank`; `queryByRole('link', { name: /naše pravilo/ })` je `null`; `queryByRole('link', { name: /Pretpostavka/ })` je `null`.
  - `it('offers a retry when parameters fail to load')` — prvi `apiGet` odbijen sa `new ApiError(500, 'Server Error')` (konstruktor Faze A: `status`, `message`, `errors = {}`), drugi razriješen → `await findByText('Parametri trenutno nijesu dostupni')`; `fireEvent.click(getByRole('button', { name: 'Pokušaj ponovo' }))` → `await findByText('Gubici sistema')`; `apiGet` pozvan 2 puta.
  - `it('lists data sources and attributions')` — 9 imena iz `DATA_SOURCES` (`getByText` za svako) i `getByText('© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore')`.
- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/sources/sources-page.test.tsx`.
- [ ] **Step 3: Implementiraj** hook, komponente i stranicu po Interfaces i tekstu iznad (ikonice iz `lucide-react`: `Check`, `TriangleAlert`, `ExternalLink`, `CircleAlert`; bez njega inline SVG).
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check`, `npm run build` prolaze; `php artisan test --compact --filter="serves every Inertia page"` → PASS (komponenta `sources/index` i dalje postoji).
- [ ] **Step 5: Commit** — `git add resources/js/features/sources resources/js/pages/sources && git commit -m "feat(sources): sources and parameters page"`

---

### Task 9: Završna provjera i predaja

**Files:**
- Modify: `tests/Feature/Foundation/ContainerTest.php` (brišu se samo dva reda dataseta `// tok: geocode-sources`)
- Modify: ugovorni testovi iz Task 1 Step 4 (briše se samo `->skip('tok: geocode-sources')`)

- [ ] **Step 1: Ugovorni testovi** — obriši redove `NominatimClient` i `Geocoder` sa `// tok: geocode-sources` iz dataseta `NotImplemented` (ništa drugo); skini `->skip('tok: geocode-sources')`. Pokreni `php artisan test --compact tests/Feature/Foundation/ContainerTest.php` i te ugovorne fajlove → PASS. Ako ugovorni test ipak pada, ne mijenjaj ni njega ni primjer — vrati `skip` i navedi razlog u Step 9.
- [ ] **Step 2: Stvarni podaci (lokalna baza toka)** — `php artisan voltis:import-emapa --dir=/Users/petar/work/personal/voltis/storage/app/emapa` → izlaz sadrži `fajlova: 16` i `preskočeno: 0.`; `php artisan tinker --execute 'echo DB::table("addresses")->count()." ".DB::table("streets")->count();'` → `38937 2361`.
- [ ] **Step 3: Geokodiranje nad stvarnim podacima** — za svaki upit: `php artisan tinker --execute '$t = microtime(true); $r = app(App\Contracts\Geocoder::class)->search("<upit>"); echo round((microtime(true) - $t) * 1000)." ms | ".($r[0]->label ?? "-")." | ".($r[0]->source ?? "-");'`. Očekivano (prvi kandidat, `emapa`, < 300 ms):

| upit | prvi kandidat |
|---|---|
| `Aerodromska 22 Podgorica` | `Podgorica, Aerodromska 22` |
| `aerodromska 22, berane` | `Berane, Aerodromska 22` |
| `Dositeja Obradovica 2` | `Podgorica, Dositeja Obradovića 2` |
| `Babljak 74` | `Babljak 74` |
| `zeljeznicka stanica kolasin` | `Željeznička stanica, Kolašin` |
| `Avda Medjedovica` | `Podgorica, Avda Međedovića` |

   Ako je neki > 300 ms ili pogrešan, zapiši vrijeme i rezultat za izvještaj (ne podešavaj prag na slijepo).
- [ ] **Step 4: Jedan stvarni Nominatim poziv (samo opažanje)** — `php artisan tinker --execute 'dump(app(App\Contracts\NominatimClient::class)->search("Skupština Crne Gore, Podgorica"));'` → lista kandidata sa `lat` ≈ 42,44 ili `SourceUnavailable`. Zabilježi; ne ponavljaj.
- [ ] **Step 5: Stranica** — `curl -sk -o /dev/null -w '%{http_code}' "$(php artisan config:show app.url | awk '{print $NF}')/izvori"` → `200`. Ako imaš pregledač, otvori `/izvori` na širini 1440 i 390 i uporedi sa `docs/design/export/izvori-1440.png` i `izvori-390.png`; razlike (osim namjernih iz „Odluke ovog plana") popravi ili navedi u izvještaju. Bez pregledača — napiši to u izvještaju.
- [ ] **Step 6: Sve provjere** — `php artisan test --compact` → sve PASS ili SKIPPED sa razlogom `tok: …`; `vendor/bin/pint --dirty --format agent` → bez preostalih izmjena; `vendor/bin/phpstan analyse` → `[OK] No errors`; `npm run types:check`, `npm run test`, `npm run build` → prolaze.
- [ ] **Step 7: Vlasništvo** — `git diff --name-only main...HEAD` → samo putanje iz Global Constraints, plus `tests/Feature/Foundation/ContainerTest.php` (dva obrisana reda) i ugovorni testovi sa skinutim `skip`-om.
- [ ] **Step 8: Commit** — `git commit -am "test(geocode): enable geocode-sources contract tests"` (redovi iz `ContainerTest`, skip-ovi, eventualne pint izmjene).
- [ ] **Step 9: Javi orkestratoru** — `hc send t151 "tok geocode-sources: gotovo, stream/geocode-sources, geocode addresses→streets→Nominatim (keš 7 d, 1 zahtjev/s, 503 kad izvor ne radi), /api/parameters, /izvori; stvarni podaci: <6/6 tačno, najsporiji N ms>; Nominatim live: <ok|SourceUnavailable>; ugovorni testovi: <PASS|skip vraćen: razlog>; vizuelno: <provjereno|bez pregledača>"`
