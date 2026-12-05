# Voltis — dizajn (2026-12-04)

Autor: Petar Simonović (24/076), Ana Vukićević (24/136).
Status: **nacrt, čeka pregled tima.** Poslije odobrenja iz njega se pišu planovi (`docs/superpowers/plans/`), a implementaciju rade AI agenti u talasima iz §8.

Dogovor tima je `docs/SPEC.md`. Ovaj dokument **ne ponavlja** SPEC, nego dodaje odluke koje su za implementaciju morale biti donijete unaprijed — zaključane ugovore, interfejse i raspored. Gdje ovaj dokument i SPEC kažu različito, **važi ovaj dokument** (promjena procedura i/ili dokumentovana razlika), osim pravila 0.1–0.7 iz SPEC-a koja ostaju iznad svega.

## 1. Cilj i ograničenja

- **Rok:** 11.12.2026. u 23:59. Posao koji skuplja podatke mora raditi na produkciji **do 5.12.** (SPEC §0.7).
- **Bez Dockera.** Petar sam radi deploy na VPS. Lokalno radimo kroz Herd.
- **Bez Google servisa** (SPEC §0.2).
- **Novi izvor:** uz pisanu dozvolu TELETEH DOO (`docs/permissions/emapa-2026-12-04.md`) koristimo eMapu kao dodatni izvor — bez vlasnika i tereta — sa atribucijom „© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore". Ovo je dokumentovani izuzetak od pravila „samo javni, otvoreni izvori" (SPEC §0.2).
- **eMapa pristup**, uz pisanu dozvolu TELETEH DOO (vidi zapis dozvole):

  1. **Bulk, offline — urađeno 4.12.2026.** Adrese i ulice za 8 područja (Podgorica, Nikšić, Bar, Herceg Novi, Budva, Berane, Kolašin, Žabljak; ćelije ~0,02°, ukupno 175 ćelija po sloju) preuzeo je Petar skriptom `scripts/emapa_browser/console-snippet.js`, pokrenutom u DevTools konzoli svog Chrome-a. Drugi načini ne rade: klijenti van pregledača (curl, httpx) dobijaju Cloudflare 403, a Playwright/headless Chrome eMapa sama odbija kao „ugrađeni pregledač".
     - **Fajlovi:** `storage/app/emapa/voltis-emapa-<područje>-<sloj>.ndjson` (16 fajlova, ~15 MB, van gita). Svaka linija je jedna ćelija: `{"bbox": "x0,y0,x1,y1", "body": "<GeoJSON FeatureCollection kao string>"}`; `bbox` je u EPSG:3857.
     - **Format feature-a** (geometrija je WGS-84 lon/lat, **ne** 3857):
       - `addresses`: `Point`, `properties: {"address": "Podgorica, Ulica Komunica Botun 45", "number": "45"}` — dio prije prvog zareza je naselje, ostatak ulica + broj;
       - `streets`: `MultiLineString`, `properties: {"id": 100145425, "name": "Avda Međedovića"}`.
     - Ćelije se dodiruju, pa se isti feature može pojaviti u dvije ćelije: uvoz radi dedup (adrese po `address` + tački zaokruženoj na 6 decimala; ulice po `id`).
     - Komanda `php artisan voltis:import-emapa` čita ove fajlove i puni tabele `addresses` i `streets` (§5.2). Agenti **nikad** ne zovu eMapu radi bulk podataka; samo uvoze fajlove. Ako fajlova nema (npr. na serveru prije nego ih Petar prekopira), komanda ne radi ništa, a geokodiranje ide preko Nominatim-a.

  2. **Live, per-klik** — eMapa anonimno izlaže `/api/parcele/at?layer={objekti|parcele}&lng={lng}&lat={lat}`. Za `objekti` vraća GeoJSON objekta ispod tačke sa atributima: `id`, `gml_id`, `Broj_parcele`, `Katastarska_opština`, `Katastarski_srez`, `Opština`, `Površina`, `h` (visina u metrima), `hs` (šifra tipa krova; viđeno `g` za dvovodni — mapa šifru samo **predlaže** kao tip krova, korisnik potvrđuje kao u FR-3; nepoznata šifra = bez prijedloga). Za `parcele` vraća poligon parcele + broj parcele + K.O. + opština. **Geometrija je EPSG:3857 metri** — pri upisu `ST_Transform(ST_SetSRID(geom, 3857), 4326)`.

     **Kako ovo koristimo u kodu:** Laravel `EmapaClient` (`app/Services/Sources/Emapa/`, interfejs `App\Contracts\EmapaClient` iz Faze A) poziva ovaj URL sa servera i kešira odgovor u Redis-u 7 dana po `(layer, round(lng,6), round(lat,6))`. Redis lock drži ≤ 1 zahtjev u sekundi prema eMapi. Izuzetak od §10: prema eMapi nema ponovnih pokušaja (403 se ne popravlja ponavljanjem, a obećali smo 1 zahtjev u sekundi); šalje se samo Chrome User-Agent, po tački 2 dozvole, bez drugih zaglavlja pregledača. Pozivaoci:
     - `GET /api/buildings/at` (klik na mapi ili centar nacrtanog poligona) → `objekti` i `parcele` za tu tačku, redosljed u §5.3. Podaci iz `objekti` ulaze u procjenu (obris, površina, visina, tip krova), a broj parcele + K.O. + opština idu u tehnička polja CEDIS obrasca 002 (bez ličnih podataka);
     - `NeighborHorizon` (FR-17) **ne zove eMapu** (36 poziva na 1 req/s ruši NFR-2 < 5 s): susjedi i njihove visine dolaze iz baze — Overture `buildings` i već keširani `buildings_emapa`.

     **Poznato stanje (provjereno 4.12.2026):** iz pravog pregledača endpoint vraća 200; sa servera (curl sa Chrome User-Agent-om) vraća Cloudflare 403. Tim je odlučio da per-klik ostaje ovako dizajniran. Ponašanje kad eMapa ne vrati 200 je **dio ugovora**, ne greška: `EmapaClient` vraća `null` (i bilježi `emapa_unavailable` u log), `/api/buildings/at` pada na Overture, a `NeighborHorizon` na Overture visine. Agent ovo **ne pokušava zaobići** (bez stealth zaglavlja, bez headless browsera na serveru); ako u produkciji stalno dobija 403, to javlja orkestratoru i tim odlučuje.

  3. **Što ne radimo:** nikakav masovni uvoz `objekti` ili `parcele` (bulk endpointi za njih vraćaju 401), nikakvi podaci o vlasnicima i teretima (`/api/pup/*` — plaćeni dio), nikakvo ponovno bulk preuzimanje bez novog odobrenja.

  4. **Posljedice za SPEC §20 i §9:**
     - §20.3 `assumed_building_height` ostaje rezerva iza `h` iz eMape i `height`/`num_floors` iz Overture-a.
     - Tabele `buildings_emapa` i `parcels` se pune **lijeno** — samo objekti i parcele koje Voltis dobije per-klik (§5.2).
     - Overture ostaje **primarni bulk izvor zgrada** za 3D mapu, indikativni potencijal i rezervu za klik (MAP-1, FR-1, FR-17).

  5. **Atribucija** u aplikaciji i na stranici Izvori: „© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore". Uz svaki broj izvučen iz eMape UI prikazuje istu oznaku kroz `<SourceBadge src="emapa">`.
- **Jezik UI-ja:** crnogorski, latinica, ijekavica. Kod je na engleskom.

## 2. Tehnologija (usvojeno)

- **Backend:** Laravel 13.45, PHP 8.4, Pest. Boost instaliran (`.mcp.json`, `AGENTS.md`, `boost.json`).
- **Frontend:** React 19 + TypeScript + Inertia 3, Tailwind v4, shadcn, Wayfinder (dolazi sa React starter kitom).
- **Baza:** Homebrew Postgres 18 + PostGIS (`brew install postgis`; Faza A provjerava da ekstenzija radi nad Postgres-om 18).
- **Keš i red poslova:** Redis (Homebrew, već radi); `queue:work` i `schedule:work`.
- **pv-engine:** FastAPI + pvlib, Python preko `uv` (verzije zaključava Faza A u `pv-engine/uv.lock`). Pokreće se kroz `composer run dev`, uz `queue:work`, `schedule:work` i `vite`.
- **Mapa:** MapLibre GL JS, `pmtiles`; crtanje poligona vlastitom logikom (sa poništavanjem tjemena).
- **PDF u pregledaču:** `pdf-lib`, `jszip`.
- **Grafikoni:** Recharts.
- **Store:** zustand.
- **Testiranje:** Pest (PHP), pytest (pv-engine), vitest (frontend logika). Starter kit već nosi vitest 5 kroz `vite-plus`; Faza A ga podesi bez `--legacy-peer-deps`. Nijedan test ne izlazi na mrežu: `Http::preventStrayRequests()` je globalno uključeno.
- Tačne verzije biblioteka zaključavaju `composer.lock`, `package-lock.json` i `uv.lock` u Fazi A; spec ih ne propisuje.

Dodatne NPM i Composer biblioteke instalira **samo Faza A**, da tokovi ne mijenjaju `package.json` i `composer.json` u isto vrijeme.

## 3. Hosting i procesi

- `https://voltis.test` preko Herda (već linkovano i secure).
- Lokalni dev: `composer run dev` pokreće istovremeno `queue:work`, `schedule:work`, `vite` i (dodajemo) `uv run uvicorn pv_engine.main:app --port 8001`. Herd servira sajt, pa `php artisan serve` nije potreban.
- Produkcija: radi je Petar; nije dio ovog plana.

## 4. Konvencije koje svi tokovi dijele (važno, lako se pobrkaju)

Ovo je u §5.1 SPEC-a. Ponavljam samo ono što ima test u Fazi A:

- **Azimut** se čuva u PVGIS konvenciji („aspect"): 0 = jug, −90 = istok, 90 = zapad, ±180 = sjever.
  - Pretvaranje u pvlib kompas: `pvlib_az = (aspect + 180) mod 360`.
- **Nagib** 0 = horizontalno.
- **Horizont** je niz od 36 vrijednosti, počev od sjevera, u smjeru kazaljke, svakih 10°. PVGIS `printhorizon` vraća **49 tačaka na 7,5°** sa `A` u PVGIS konvenciji (0 = jug, −90 = istok); konvertuje se u naš oblik: `kompas = (A + 180) mod 360`, pa linearna interpolacija na 0°, 10°, … 350°.
- **Open-Meteo zračenje** je prosjek *prethodnog* sata. Položaj sunca računamo za `ts − 30 min`.
- **Vjetar:** `wind_speed_unit=ms`.
- **Vrijeme:** UTC svuda; dnevni zbir po lokalnom danu `Europe/Podgorica`.
- **Albedo:** 0,2; **model:** izotropno nebo (isto kao Open-Meteo satelit, da bi očekivano i izmjereno bili uporedivi).

Faza A piše testove za sve ovo (`tests/Unit/Support/AspectTest.php`, `tests/Feature/Support/{GridCellTest,HorizonTest}.php`).

## 5. Model podataka

Osnova je §9 SPEC-a. Ovdje su promjene i dodatna polja:

### 5.1 Promjene na SPEC §9

- `users`: bez `password`. Sesije u Redis-u.
- `roofs`: dodata `emapa_building_id BIGINT NULL`, `is_showcase BOOLEAN` (tačno jedan red je `true` — krov sa landinga) i `forecast_fetched_at TIMESTAMPTZ` i `satellite_fetched_at TIMESTAMPTZ` (NFR-1 i NFR-3; UI prikazuje koliko je star svaki sloj, odvojeno).
- `assessments.id` je UUID; dodata polja:
  - `inputs JSONB` (sve što je korisnik unio, uključujući `overrides`),
  - `roof_geometry JSONB` (površina, iskoristiva površina, max kWp, izvor azimuta),
  - `horizon JSONB` ({terrain[36], buildings[36]|null, combined[36]}),
  - `in_montenegro BOOLEAN`.
- `parameters`: primarni ključ je **`(key, valid_from)`** (umjesto samo `key`), da se istorija tarifa čuva. Novi parametar se dodaje insertom; stari ostaje.

### 5.2 Nove tabele

- `grid_cells` (`cell TEXT PK`, `lat`, `lng`, `optimal_specific_yield REAL`, `fetched_at TIMESTAMPTZ`): PVGIS optimum po ćeliji mreže 0,025° (indikativni potencijal na mapi, popunjava se lijeno).
- `buildings_emapa` (`id BIGINT PK` = eMapa feature `id`, `parcel_no TEXT`, `cadastral_municipality TEXT`, `municipality TEXT`, `area_m2 REAL`, `height_m REAL` (= `h`), `roof_code TEXT` (= `hs`), `geom MultiPolygon 4326 GiST`, `fetched_at TIMESTAMPTZ`): objekti dobijeni per-klik; puni se lijeno.
- `parcels` (`id BIGINT PK` = eMapa feature `id`, `parcel_no TEXT`, `cadastral_municipality TEXT`, `municipality TEXT`, `geom MultiPolygon 4326 GiST`, `fetched_at TIMESTAMPTZ`): parcele dobijene per-klik; tehnička polja CEDIS obrasca 002.
- `addresses` (`id BIGSERIAL PK`, `label TEXT` (izvorni `address`), `settlement TEXT`, `street TEXT`, `house_no TEXT`, `point Point 4326 GiST`, `source TEXT`, `fetched_at TIMESTAMPTZ`; unique `(label, point)`; trigram indeks na `label` za pretragu): vlastito geokodiranje iz eMapa bulk-a; Nominatim je rezerva.
- `streets` (`id BIGINT PK` = eMapa `id`, `name TEXT`, `geom MultiLineString 4326 GiST`, `source TEXT`, `fetched_at TIMESTAMPTZ`): rezerva za geokodiranje kad nema kućnog broja (tačka na sredini ulice).
- `montenegro_border` (`id INT PK`, `geom MultiPolygon 4326 GiST`): statičan obris iz OSM-a, za provjeru „objekat u CG".

### 5.3 Izvor zgrade za klik

Azimut krova aplikacija računa metodom iz SPEC §6.1 (orijentisani omotač, geodetski azimut). Za krov 2090/144 to daje aspect 55°; vrijednost 54° u `docs/design/data/real-data.json` i primjerima je iz najduže stranice obrisa i služi samo kao primjer oblika podataka.

`GET /api/buildings/at?lat&lng` redom:

1. `EmapaClient` → `objekti` (i `parcele`) za tačku. Ako vrati objekat: upsert u `buildings_emapa` (i `parcels`), odgovor sa `source: "emapa"`, obrisom, `area_m2`, `height_m`, `roof_code` i `parcel`.
2. Inače Overture `buildings` (`ST_Contains`) → `source: "overture"`, obris + `height`/`num_floors`/`roof_shape`/`roof_direction`.
3. Inače 404 → UI nudi crtanje poligona (FR-2).

3D mapa i indikativni potencijal koriste **samo** Overture (`buildings.pmtiles`); eMapa se ne miješa u pločice.

Ugovor pločica: fajl `public/tiles/buildings.pmtiles` (van gita; pravi ga `scripts/build_pmtiles.sh`), URL `/tiles/buildings.pmtiles`, sloj `buildings`, zoom 14–16, svojstva `id`, `render_height`, `height_known`, `potential` (izostaje kad nije poznat). Potencijal postoji tek kad `pvgis-assess` implementira `optimalAngles`; tada se skripta pokreće ponovo. Na serveru Petar pokreće skriptu ili kopira fajl.

## 6. Ugovori API-ja

### 6.1 Izvor uz svaki broj (FR-14)

Svaki broj koji UI prikazuje je `Sourced<T>`:

```ts
type Sourced<T> = { value: T; unit?: string; src: string };
```

Odgovor nosi i `sources` rječnik:

```ts
type SourceInfo = { label: string; url: string; date: string; needs_source: boolean };
type ApiResponseBase = { /* ... */; sources: Record<string, SourceInfo> };
```

Komponenta `<SourceBadge src="pvgis">` sama renderuje popover.

### 6.2 `POST /api/assess` (centralni ugovor)

> **Napomena (5.12.2026, odluka N26):** primjer ispod je ilustracija iz prve verzije dizajna. Obavezujući oblik zahtjeva i odgovora je `resources/js/fixtures/assess.request.json` / `assess.json` i tip `AssessRequest` / `AssessResponse` iz Faze A (plan `2026-12-04-faza-a-temelj.md` Task 9–10, po primjeru iz plana `2026-12-04-tok-pvgis-assess.md`): između ostalog `tilt_deg`/`aspect_deg` su `null` kad ih korisnik nije dirao (`src: user` samo za poslatu vrijednost), `economics` je `null` van Crne Gore, odgovor nosi `inputs`, `stale` i `recommendation.variants`. Kad se ovaj primjer i Faza A razlikuju, važi Faza A.

Primjer je stvaran krov iz `docs/design/data/real-data.json` (parcela 2090/144, K.O. Podgorica III), uz primjer unosa 5.000 kWh/god.

```jsonc
// zahtjev
{
  "building_id": "overture_id?",         // ili polygon
  "emapa_building_id": 173393,           // opciono, kad je zgrada došla iz eMape
  "polygon": { /* GeoJSON Polygon? */ },
  "roof_type": "flat|mono|gable",
  "tilt_deg": 30,                         // opciono; za ravan krov predloži optimum
  "aspect_deg": 54,                       // PVGIS konvencija; 0 = jug
  "consumption": { "kind": "kwh_year|bill_monthly_eur|kwh_monthly", "value": 5000, "values": null },
  "connection_kw": 11,
  "phases": 3,
  "has_discount": false,
  "building_type": "house|apartment_building|other",
  "overrides": { "kwp": null, "price_per_kwp": null, "usable_factor": null, "panel_wp_per_m2": null }
}

// odgovor
{
  "id": "uuid",
  "roof": {
    "area_m2": { "value": 159.93, "unit": "m²", "src": "emapa" },
    "usable_area_m2": { "value": 112, "unit": "m²", "src": "param:usable_factor" },
    "max_kwp": { "value": 25.2, "unit": "kWp", "src": "param:panel_wp_per_m2" },
    "aspect_deg": { "value": 54, "src": "emapa|overture|user|voltis" },
    "tilt_deg": { "value": 30, "src": "user|pvgis" },
    "centroid": [42.43226, 19.27724],
    "in_montenegro": true
  },
  "horizon": { "terrain": [/*36*/], "buildings": null, "combined": [/*36*/] },
  "production": {
    "kwp": { "value": 3.9, "src": "rules" },
    "kwh_year": { "value": 4994, "unit": "kWh", "src": "pvgis" },
    "kwh_month": { "value": [/*12*/], "unit": "kWh", "src": "pvgis" },
    "specific_yield": { "value": 1280.4, "unit": "kWh/kWp", "src": "pvgis" }
  },
  "recommendation": {
    "kwp": 3.9,
    "regime": "net_metering|net_billing|out_of_scope",
    "pack_eligible": true,
    "rules": [
      { "id": "R1", "fired": true, "title": "...", "explanation": "...", "basis": "naše pravilo iz čl. 68" }
    ],
    "warnings": []
  },
  "economics": {
    "investment": { "value": 5070, "unit": "EUR", "src": "param:price_per_kwp" },     // 3,9 kWp × 1.300 €/kWp sa PDV-om
    "savings_year": { "value": 508.23, "unit": "EUR", "src": "voltis" },   // null dok neka tarifa nema vrijednost ili ima needs_source
    "payback_years": { "value": 10.0, "unit": "years", "src": "voltis" },
    "co2_kg_year": { "value": 3691, "unit": "kg", "src": "param:emission_factor_ifi" },  // 4.994 kWh × 0,739
    "breakdown": { /* po mjesecima i po stavkama računa (§13, P4); brojevi: docs/superpowers/plans/review/economics_reference.py */ }
  },
  "sources": {
    "pvgis": { "label": "PVGIS 5.3 (EU JRC)", "url": "...", "date": "2026-12-04", "needs_source": false },
    "param:price_per_kwp": { "label": "Emanuel Gruppe, 5 kW na mreži, cijena sa PDV-om (donja granica)", "url": "https://emanuel-gruppe.me/solarni-paneli/ugradnja-za-kuce/", "date": null, "needs_source": false }
  }
}
```

### 6.3 Ostali endpointi

Lista i putanje su u §10 SPEC-a. Dopune:

- `GET /api/assessments/{id}` vraća sačuvanu procjenu (isti oblik kao `POST /api/assess`, uz `stale` i `fetched_at`); javan po UUID-u, kao `/pack`.
- Procjena se uvijek upisuje i ima `kwp > 0`. Ako se potrošnja ne može pretvoriti u kWh (unos iznosa računa dok potrebne tarife nemaju vrijednost; vrijednost sa `needs_source` se koristi i prikazuje kao „nepotvrđeno"), `POST /api/assess` vraća 422 na polju potrošnje: „Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh." Isto 422 (tekst upozorenja R3: „Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.") dobija potrošnja premala za sistem.
- `GET /api/geocode?q=` radi **prvo preko lokalne tabele `addresses` (eMapa)**, pa `streets`, pa Nominatim ako nema pogodka. Svaki kandidat nosi `source` (`emapa` ili `nominatim`).
- `GET /api/buildings/at?lat&lng` radi po §5.3; odgovor uvijek nosi `source` (`emapa` ili `overture`) i polja koja taj izvor ima (ostala su `null`).
- `POST /api/roofs` prima `{assessment_id}`: krov se čuva iz urađene procjene. Tok Sačuvaj i prati: prijavljen korisnik → `POST /api/roofs`; neprijavljen → `/prijava?assessment=<uuid>`, link u mejlu nosi `?assessment`, potvrda prijave sačuva krov i vodi na `/moj-krov`.
- `GET /api/roofs` vraća krovove prijavljenog korisnika (ekran Moj krov).
- Vremena u API odgovorima su UTC sa `Z`. U bazi i prema izvorima satni `ts` je kraj sata; API prognoze izlaže početak sata (`hours[].start`), pa su najbolji sati „11–14 h“ lokalno.
- `GET /api/packs`, `POST /api/packs`, `PATCH /api/packs/{pack}` (prijava): zapis paketa dokumenata — samo `assessment_id`, `step_status`, `dates`; bez ličnih podataka.
- `POST /api/roofs/{id}/production` prima `{day, kwh}` ili `{csv: "date,kWh\n..."}`; vraća **pregled** prije upisa (`dryRun=true`).

### 6.4 pv-engine

Isti za prognozu i satelit, bez spoljnih poziva, bez konstanti u kodu.

```python
# POST /simulate
{
  "roofs": [
    {"id": "...", "cell": "42.4375_19.2625", "lat": 42.44, "lon": 19.26,
     "tilt": 30, "aspect": 0, "kwp": 5, "gamma_pdc": -0.0029, "loss": 0.14,
     "horizon": [/*36 vrijednosti, od sjevera u smjeru kazaljke (§4)*/]}
  ],
  "series": {
    "42.4375_19.2625": [
      {"ts": "2026-12-04T10:00:00Z", "ghi": 350, "dni": 450, "dhi": 80, "temp": 7, "wind": 2.1}
    ]
  }
}
# → {"results": [{"roof_id": "...", "hours": [{"ts": "...", "kwh": 2.4}]}]}

# POST /validate
{ "roof": { /* ...sve polja gore... */ },
  "tmy": [ /*8760 ulaza*/ ],
  "pvgis_kwh_year": 1402 }
# → { "engine_kwh_year": 1395, "pvgis_kwh_year": 1402, "diff_pct": -0.5 }
```

Zahtjevi nose i `model: {albedo, faiman_u0, faiman_u1}` iz `parameters` (bez konstanti u pv-engine-u).

Laravel zove `/simulate` **dva puta po satu**: jednom za prognozu, jednom za satelit. TMY za `/validate` povlači komanda `voltis:validate`, ne pv-engine.

## 7. Struktura repozitorijuma i vlasništvo

```
app/
├─ Models/                 A
├─ Support/                A    # Parameters, SourceMeta, GridCell, AspectConverter
├─ Contracts/              A    # interfejsi i DTO-ovi
├─ Services/<Modul>/       tok  # Sources/, Roof/, Rules/, Economics/, Assessment/, Monitoring/, ...
├─ Http/Controllers/Api/<Modul>/   tok
├─ Http/Requests/<Modul>/  tok
├─ Jobs/                   A pravi prazne, tok popunjava
routes/
├─ api/<modul>.php         tok
├─ web/<modul>.php         tok
database/
├─ migrations              A
├─ seeders                 A (parameters, demo krovovi, montenegro_border)
pv-engine/                 tok pv-engine (A: Pydantic šeme + primjer JSON)
scripts/
├─ overture_import.sql     tok buildings-import
├─ emapa_browser/console-snippet.js   Petar ručno, u svom Chrome-u (bulk je već urađen; agenti ga ne pokreću)
├─ load_buildings.sh       tok buildings-import
├─ build_pmtiles.sh        tok buildings-import
tests/
├─ Feature/Contract/       A (ugovorni testovi, uz .skip('tok: X'))
├─ Fixtures/sources/       A (snimljeni odgovori izvora)
resources/js/
├─ types/contracts.ts      A
├─ fixtures/*.json         A
├─ stores/                 A
├─ components/ui, source-badge, layouts   A
├─ pages/<modul>/          tok
└─ features/<modul>/       tok
```

**Pravilo:** svaki fajl ima jednog vlasnika. Ako tok misli da mu treba izmjena nečeg što je u vlasništvu A, javlja orkestratoru (glavna sesija) preko `hc send`.

## 8. Faze i tokovi

### Faza A — ugovori i temelj (orkestrator, u glavnoj sesiji)

1. Instalirati **PostGIS** (`brew install postgis`), **DuckDB**, **tippecanoe**; `CREATE EXTENSION postgis` u bazama `voltis` i `voltis_testing`.
2. Dodati biblioteke: `maplibre-gl`, `pmtiles`, `zustand`, `recharts`, `pdf-lib`, `jszip`, `date-fns`, `three`, `@react-three/fiber`, `@react-three/drei`, `motion`, `@fontsource/bricolage-grotesque`, `@fontsource/ibm-plex-sans`, `@fontsource/ibm-plex-mono` (NPM; fontovi se serviraju sa našeg domena, bez Google Fonts); `league/csv` (Composer). Podesiti vitest bez `--legacy-peer-deps`. U `tests/Pest.php` uključiti `Http::preventStrayRequests()`.
3. `composer run dev` dopuniti sa `schedule:work` i `uv run uvicorn pv_engine.main:app --port 8001`.
4. **Migracije i modeli** (cijeli §5 ovog dokumenta + §9 SPEC-a).
5. **Seederi:** `parameters` (sve ključeve iz §6–8 SPEC-a, nepotvrđene sa `needs_source=true`), `montenegro_border` (GeoJSON), demo krovovi (§8 ovog dokumenta).
6. **Prazne servisne klase** sa potpisima i `NotImplemented` izuzecima.
7. **Prazni job-ovi** `FetchHourlySeries`, `RecalibrateRoofs`, `RefreshAssessments`.
8. **Ugovorni testovi** za svaki endpoint sa `->skip('tok: X')`, uz fixture iz `tests/Fixtures/sources/`.
9. **TS tipovi i fixtures** za sve odgovore API-ja; `useMapStore`, `useAssessmentStore`, `useChatStore` (stanje razgovora, `sessionStorage`, preživljava prelaz landing → `/mapa`).
10. **Shell UI po dizajnu iz `docs/design/`:** tokeni (boje, tipografija, razmaci) kao Tailwind v4 CSS varijable, layout, rute `/` (landing) i `/mapa`, prazne stranice; `<SourceBadge>` i prazan `<ChatPanel variant="hero|sidebar">`.
11. **pv-engine skelet:** FastAPI, Pydantic šeme, prazne funkcije sa testovima koji padaju.
12. Git commit „Faza A gotova". Grana `main`.

### Faza B, talas 1

| Tok | Grana | Čeka | Rok |
|---|---|---|---|
| `pv-engine` | `stream/pv-engine` | – | 5.12. |
| `series` ⚡ | `stream/series` | `pv-engine` | 5.12. |
| `roof-geometry` | `stream/roof-geometry` | – | 6.12. |
| `rules` | `stream/rules` | – | 6.12. |
| `economics` | `stream/economics` | – | 6.12. |
| `buildings-import` | `stream/buildings-import` | – | 6.12. |
| `emapa` | `stream/emapa` | – (fajlovi su već u `storage/app/emapa/`): `voltis:import-emapa` + `EmapaClient` sa kešom, lock-om i `null` pri ne-200 | 6.12. |
| `map` | `stream/map` | `buildings-import` (pmtiles) | 7.12. |
| `auth-roofs` | `stream/auth-roofs` | `series` (prvo povlačenje) | 7.12. |
| `landing` | `stream/landing` | – (chat i podaci demo krova preko ugovora iz Faze A) | 7.12. |

### Faza B, talas 2

| Tok | Čeka | Rok |
|---|---|---|
| `pvgis-assess` | `roof-geometry`, `rules`, `economics` | 7.12. |
| `geocode-sources` | `emapa` (tabele `addresses`, `streets`) | 7.12. |
| `assess-ui` | – (fixtures) | 7.12. |
| `monitoring-api` | `series` | 8.12. |
| `monitoring-ui` | – (fixtures) | 8.12. |

### Faza B, talas 3

| Tok | Čeka | Rok |
|---|---|---|
| `chat` | `map`, `assess-ui` | 9.12. — implementira `<ChatPanel>` u oba izgleda (`hero` na landingu, `sidebar` na mapi) |
| `cedis-pack` | `pvgis-assess` | 9.12. |

### Faza C (Petar i 1–2 agenta)

- spajanje svih grana u `main` (redom iz tabela iznad);
- end-to-end testovi;
- `voltis:control-group` (kontrolna grupa od 20 krovova);
- sigurnost (throttle, CSRF, policy testovi);
- README, atribucije, provjera linkova;
- predaja Petru za deploy, najkasnije 10.12. (deploy radi Petar).

## 9. Demo krovovi

Seed (`DemoRoofsSeeder`) upisuje 8 krovova koji pripadaju demo korisniku: 7 iz tabele ispod i krov sa landinga (parcela 2090/144, K.O. Podgorica III, iz `docs/design/data/real-data.json`, `is_showcase = true`) (email iz `.env`: `VOLTIS_DEMO_EMAIL`). Obrisi se uzimaju iz OSM-a (Overpass) jednom, u Fazi A, i čuvaju kao GeoJSON u `database/seeders/data/demo_roofs.geojson`, da seed ne ide na mrežu. `FetchHourlySeries` ih počinje pratiti odmah, da imamo 6 dana istorije za odbranu.

| # | Opis | lat, lng | Tip krova | Nagib |
|---|---|---|---|---|
| 1 | Skupština Crne Gore, Podgorica (OSM way 51497832) | 42.43988, 19.26045 | flat | 0 |
| 2 | Zgrada tehničkih fakulteta UCG, Podgorica (OSM way 28538070) | 42.44304, 19.24025 | flat | 0 |
| 3 | Stambena zgrada kod Delta City-ja, Podgorica (OSM way 491572867) | 42.43811, 19.23456 | flat | 0 |
| 4 | Kuća Gorica, Podgorica (OSM way 564418097) | 42.45926, 19.27282 | gable | 30 |
| 5 | Kuća, Kolašin (OSM way 1543279396) | 42.82291, 19.52117 | gable | 35 |
| 6 | Kuća, Žabljak (OSM way 232476358) | 43.15360, 19.12563 | gable | 40 |
| 7 | Kuća, Bar (OSM way 585652844) | 42.08939, 19.10188 | gable | 30 |

Open-Meteo pozivi dnevno: 7 krovova → 6 različitih ćelija 0,025° → ~150 poziva dnevno (ispod limita 10.000).

## 10. Greške i otpornost

- Svaki klijent izvora: 2 ponovna pokušaja sa pauzom, pa `SourceUnavailable`. Nema podrazumijevane vrijednosti.
- `/api/assess` kad PVGIS ne odgovori: vraća keširan rezultat sa `stale: true` i `fetched_at`; ako nema keša, 503 + poruka na crnogorskom.
- `FetchHourlySeries` kad ćelija padne: stari redovi ostaju, `*_fetched_at` se ne pomjera, ponovni pokušaj u sljedećem satu.
- Parametar koji nedostaje → izuzetak. Parametar sa `needs_source=true` → UI pokazuje „nepotvrđeno".
- Validacija kroz Form Request klase, poruke u `lang/cnr/validation.php` (pravi A).

## 11. Sigurnost i privatnost

- IDOR: svi resursi preko vlasnika (`$user->roofs()->findOrFail($id)`); testovi A pokrivaju.
- Magic link: hash tokena, 15 min, jednokratan; throttle po emailu i IP-u.
- JMB, ime i adresa stanovanja — **nikad na serveru**. PDF obrasci se prave u pregledaču. Nacrt (bez JMB-a) se čuva samo u `localStorage`.
- CSP: dozvoljeni `tile.openstreetmap.org`, `tiles.openfreemap.org`, `s3.amazonaws.com` (terrain). Pregledač ne zove ostale izvore direktno (SPEC §5), pa ih CSP ne treba.
- Nikad shell poziv sa korisničkim unosom.

## 12. Vizuelni dizajn i landing

### 12.1 Dizajn prije koda

Izgled cijele aplikacije i landing stranice pravi posebna dizajn sesija (Claude Fable 5.2) u pen.dev-u, po `docs/design/BRIEF.md`. Rezultat je u `docs/design/`: `voltis.pen` (dizajn sistem, svi ekrani za desktop i telefon, landing kadrovi) i `MOTION.md` (specifikacija animacija). Faza A pravi tokene i layout po tom dizajnu; svi UI tokovi (`map`, `landing`, `assess-ui`, `monitoring-ui`, `chat`, `cedis-pack`, `geocode-sources`, `auth-roofs`) ga prate. Dizajn mora biti gotov i pregledan prije pokretanja tokova.

### 12.2 Landing (`/`)

Mapa se seli na `/mapa`. Landing je 3D priča na skrol: scena je zakačena preko cijelog ekrana, a napredak skrola pokreće kameru, sunce i objekte. Ciljni izgled scene su filmski kadrovi landinga u `docs/design/voltis.pen`; scena u kodu ih prati što bliže. Dozvoljeni su CC0 resursi (teksture, HDRI, modeli sa Poly Haven, ambientCG, Kenney), upisani u `docs/design/ASSETS.md`; ništa iz hackathon prototipa (SPEC §0.1). Poglavlje 7 prikazuje stvarnu Crnu Goru (teren, OSM granica, naselja).

| # | Poglavlje | Interakcija |
|---|---|---|
| 1 | zora iznad Podgorice, kuća, naslov „Koliko struje može dati tvoj krov?" | kamera prati miš; dugme za chat |
| 2 | sunce prelazi nebo, sjenke se kreću preko krova | – |
| 3 | „Na koju stranu gleda tvoj krov?" | korisnik okreće kuću; prikaz „koliko struje" se mijenja (jug najviše, sjever skoro upola manje), po PVGIS tabeli iz SPEC §6.1 |
| 4 | paneli dolete na krov, energija teče u kuću i višak u mrežu | hover na panel |
| 5 | „Realno vrijeme": očekivano, izmjereno, stvarno | stvarni podaci demo krova (`GET /api/public/showcase`) |
| 6 | zelena agenda, CO₂, CEDIS papiri | – |
| 7 | kamera odleti iznad 3D Crne Gore, „Pronađi svoj krov" | vodi na `/mapa` |

- **Chat:** plutajuće dugme je uvijek vidljivo i otvara `<ChatPanel variant="hero">`. Kad bot dođe do izbora zgrade, prelazi na `/mapa` i razgovor se nastavlja u `sidebar` panelu (isti `useChatStore`). Bot je vođen razgovor iz FR-22, ne slobodni AI chat.
- **Jezik za obične ljude:** na landingu nema stručnih izraza (azimut, nagib, kWh/kWp, neto mjerenje, kalibracija). Piše se „strana krova", „koliko struje godišnje", „višak ide u mrežu i računa ti se". U aplikaciji gdje stručni pojam mora ostati (npr. izbor nagiba), uz njega stoji kratko objašnjenje običnim riječima.
- **Brojevi:** svaki broj ima izvor (`<SourceBadge>`). Ušteda u eurima se ne prikazuje dok tarife imaju `needs_source=true`.
- **`GET /api/public/showcase`** (tok `landing`): dnevni zbirovi očekivano/izmjereno za posljednjih 7 dana krova sa `is_showcase = true`, bez ličnih podataka, keš 15 min, throttle. Dok `series` nije spojen, radi nad fixture-om.
- **Performanse i pristupačnost:** 3D kod se učitava lijeno; `prefers-reduced-motion` daje statične kadrove; bez WebGL-a ili na slabom uređaju prikazuje se slika; tekst i dugmad rade bez 3D-a.
- **Tehnika:** `three` + `@react-three/fiber` + `@react-three/drei` za scenu, `motion` (`useScroll`) za vezu skrola i scene i za DOM animacije.

## 13. Odluke tima (4.12.2026)

- **CO₂:** koristi se IFI harmonizovani faktor 0,739 kg/kWh (parametar `emission_factor_ifi`; IFI v3.2, CM intermitentna, Crna Gora). Odluka P1 od 5.12.2026 (`docs/superpowers/plans/review/2026-12-04-odluke.md`, „Treći krug") zamjenjuje 0,83 kg/kWh iz odluke od 4.12. (IFI v2.0 iz 2019, zastarjelo). Gdje dizajn prikazuje raspon 1.298–4.145 kg, aplikacija prikazuje jednu vrijednost (krov 2090/144: 3.691 kg/god) sa izvorom.
- **Ušteda u eurima** se računa **sa PDV-om** (parametar `vat_rate`) na razliku računa, jer korisnik tako plaća račun; isplata viška na kraju perioda je bez PDV-a.
- **Ušteda po mjesecima (odluka P4, 5.12.2026):** obračunski period april–mart; proizvodnja i potrošnja se dijele na VT/NT (`nt_share_sunday`, `consumption_nt_share`); neto mjerenje (do `simplified_max_kw`) prenosi kWh depozit po tarifi, a ostatak se u martu plaća po `energy_price_vt/_nt` bez mreže i PDV-a; neto obračun (do `prosumer_max_kw`) daje mjesečni novčani kredit umanjen za `net_billing_discount`. OIE naknada ima prag `oie_free_kwh_month` (granični), popust važi samo za mjesec do `discount_max_kwh_period` (sve ili ništa). Naknada za gubitke ima VT i NT ključ (`network_losses_fee_vt`/`_nt`, P2), a stavka `breakdown.items.network_losses_fee` je njihov zbir. Showcase (5.000 kWh, bez popusta, procjena 4.12.2026): 508,23 €/god, povrat 10,0 god.
- **Kontrolna grupa (SPEC §16):** orkestrator u Fazi C predlaže 20 zgrada u Podgorici (10 kosih, 10 ravnih); nezavisna „prava" orijentacija dolazi iz ručno mapiranog OSM `roof:direction` gdje postoji, inače je tim mjeri na ortofotu. Petar potvrđuje CSV.
- **Tarife, mrežarina, naknade, popusti i parametri panela:** vrijednosti iz primarnih izvora su u seed-u (odluka P1, 5.12.2026; `docs/superpowers/plans/review/2026-12-05-tarife-istrazivanje.md`): cijene bez PDV-a, mrežne cijene po redu za 2026, 2027. i 2028, `price_per_kwp` 1.300 €/kWp sa PDV-om. `needs_source = true` ostaje samo za `assumed_building_height` (6,0 m, pretpostavka P+1).

## 14. Otvoreno

Tarife, mrežarina, OIE naknada, popusti, PDV, emisioni faktor, `usable_factor`, `panel_wp_per_m2`, `gamma_pdc` i cijena po kWp su potvrđeni primarnim izvorima 5.12.2026. (odluke P1–P6, `docs/superpowers/plans/review/2026-12-05-tarife-istrazivanje.md`). Ostaje:

- `assumed_building_height` (6 m, pretpostavka P+1; `needs_source = true`);
- odluka EPCG o popustima za 2027. (do tada se računa sa popustima iz 2026.);
- da li se naknada za predaju energije iz odluke REGAGEN 26/2902-22 (tač. 5c, 6c) odnosi na domaćinstva kupce-proizvođače;
- domen, VPS, SMTP.
