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

  1. **Bulk, offline** — samo `addresses` i `streets`. Povlači ih `scripts/emapa_browser/fetch.mjs` (Playwright + pravi Chrome, 1 req/s). Sirovi GeoJSON ide u `storage/app/emapa/<sloj>/<grad>_<bbox>.geojson`. Komanda `php artisan voltis:import-emapa addresses streets` ih uvozi u tabele `addresses` i `streets_emapa` (vidi §5.2). Ovo je **sve** što skidamo unaprijed. Ako pokretanje padne, proxy do Nominatim-a pokriva geokodiranje i aplikacija radi bez ovog seed-a.

  2. **Live, per-click (ovo mijenja dizajn)** — eMapa anonimno izlaže `/api/parcele/at?layer={objekti|parcele}&lng={lng}&lat={lat}`. Za objekti vraća GeoJSON **sa punim atributima** ispod tačke: `id`, `gml_id`, `Broj_parcele`, `Katastarska_opština`, `Katastarski_srez`, `Opština`, `Površina`, `h` (visina u metrima), `hs` (šifra tipa krova; `g` = dvovodni i slično — mapping u `parameters:emapa.hs.*` se popunjava inkrementalno, kako se u Voltisu kliknu stvarni krovovi). Za parcele vraća poligon parcele + broj parcele + K.O. + opština. Geometrija je **EPSG:3857 metri** (ne WGS-84).

     **Kako ovo koristimo u kodu:** Laravel `EmapaClient` (u `app/Services/Sources/Emapa/`) poziva ovaj URL u ime korisnika i odgovor kešira u Redis-u 7 dana po `(round(lng,6), round(lat,6), layer)`. Pozivaoci:
     - `BuildingAt` (klik na mapi ili centar nacrtanog poligona) → `objekti` + `parcele` u jednom hit-u kroz `Promise.all` na frontu; podataci iz objekti popunjavaju `roofs.h`, `hs`, `roof_geometry.area_m2`, a iz parcele ulaze u `document_packs` za CEDIS 002 (Broj parcele, K.O., opština — bez diranja ličnih podataka);
     - `NeighborHorizon` (FR-17) → do 36 poziva, po jedan po pravcu, sa dedupom po `id` i sa limitom 150 m (kao SPEC §6.2). Keš i Redis lock od 1 req/s drže obećanje dato vlasniku.

  3. **Što ne radimo:** nikakav masovni uvoz `objekti` ili `parcele` (ti slojevi ni ne izlažu bulk endpoint), nikakvi podaci o vlasnicima i teretima (`/api/pup/*` — plaćeni dio), nikakvo ponovno povlačenje bulka bez novog odobrenja.

  4. **Posljedice za SPEC §20 i §9:**
     - §20.3 `assumed_building_height` postaje rezerva; primarno koristimo `h` iz `objekti`. Parametar ostaje u `parameters` radi fallback-a.
     - Tabela `buildings_emapa` se **ne** popunjava bulk-om — čuvamo samo zapise objekata koje korisnik dodirne u svom krovu ili susjedu (preko `EmapaClient`), sa `source='emapa'`, `fetched_at`, `id`, `Broj_parcele`, `h`, `hs`.
     - Overture ostaje **primarni bulk izvor zgrada za 3D mapu i indikativni potencijal** (MAP-1, FR-17 pozadina). eMapa daje tačniji per-krov obris i visinu kad korisnik klikne.

  5. **Atribucija** u aplikaciji i na stranici Izvori: „© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore". Uz svaki broj izvučen iz eMape UI prikazuje istu oznaku kroz `<SourceBadge src="emapa">`.
- **Jezik UI-ja:** crnogorski, latinica, ijekavica. Kod je na engleskom.

## 2. Tehnologija (usvojeno)

- **Backend:** Laravel 13.45, PHP 8.4, Pest. Boost instaliran (`.mcp.json`, `AGENTS.md`, `boost.json`).
- **Frontend:** React 19 + TypeScript + Inertia 3, Tailwind v4, shadcn, Wayfinder (dolazi sa React starter kitom).
- **Baza:** Homebrew Postgres 18 + PostGIS (`brew install postgis`; Faza A provjerava da ekstenzija radi nad Postgres-om 18).
- **Keš i red poslova:** Redis (Homebrew, već radi); `queue:work` i `schedule:work`.
- **pv-engine:** FastAPI + pvlib, Python preko `uv` (verzije zaključava Faza A u `pv-engine/uv.lock`). Pokreće se kroz `composer run dev`, uz `serve`, `queue:work`, `schedule:work` i `vite`.
- **Mapa:** MapLibre GL JS, `pmtiles`, `terra-draw` (crtanje poligona).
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
- **Horizont** je niz od 36 vrijednosti, počev od sjevera, u smjeru kazaljke, svakih 10°. PVGIS `printhorizon` se **konvertuje** u ovaj oblik (ne pretpostavljati da je već takav).
- **Open-Meteo zračenje** je prosjek *prethodnog* sata. Položaj sunca računamo za `ts − 30 min`.
- **Vjetar:** `wind_speed_unit=ms`.
- **Vrijeme:** UTC svuda; dnevni zbir po lokalnom danu `Europe/Podgorica`.
- **Albedo:** 0,2; **model:** izotropno nebo (isto kao Open-Meteo satelit, da bi očekivano i izmjereno bili uporedivi).

Faza A piše testove za sve ovo u `tests/Contract/Conventions`.

## 5. Model podataka

Osnova je §9 SPEC-a. Ovdje su promjene i dodatna polja:

### 5.1 Promjene na SPEC §9

- `users`: bez `password`. Sesije u Redis-u.
- `roofs`: dodata `forecast_fetched_at TIMESTAMPTZ` i `satellite_fetched_at TIMESTAMPTZ` (NFR-1 i NFR-3; UI prikazuje koliko je star svaki sloj, odvojeno).
- `assessments.id` je UUID; dodata polja:
  - `inputs JSONB` (sve što je korisnik unio, uključujući `overrides`),
  - `roof_geometry JSONB` (površina, iskoristiva površina, max kWp, izvor azimuta),
  - `horizon JSONB` ({terrain[36], buildings[36]|null, combined[36]}),
  - `in_montenegro BOOLEAN`.
- `parameters`: primarni ključ je **`(key, valid_from)`** (umjesto samo `key`), da se istorija tarifa čuva. Novi parametar se dodaje insertom; stari ostaje.

### 5.2 Nove tabele

- `grid_cells` (`cell TEXT PK`, `lat`, `lng`, `optimal_specific_yield REAL`, `fetched_at TIMESTAMPTZ`): PVGIS optimum po ćeliji mreže 0,025° (indikativni potencijal na mapi, popunjava se lijeno).
- `buildings_emapa` (`id TEXT PK`, `geom MultiPolygon 4326 GiST`, `floors SMALLINT`, `height REAL`, `source TEXT`, `fetched_at TIMESTAMPTZ`): obrisi iz eMape.
- `addresses` (`id BIGSERIAL PK`, `street TEXT`, `house_no TEXT`, `settlement TEXT`, `municipality TEXT`, `point POINT 4326 GiST`, `source TEXT`, `fetched_at TIMESTAMPTZ`): vlastito geokodiranje; Nominatim je rezerva.
- `parcels` (`id TEXT PK`, `parcel_no TEXT`, `cadastral_municipality TEXT`, `municipality TEXT`, `geom MultiPolygon 4326 GiST`, `source TEXT`, `fetched_at TIMESTAMPTZ`): za automatsko popunjavanje CEDIS obrasca 002.
- `montenegro_border` (`id INT PK`, `geom MultiPolygon 4326 GiST`): statičan obris iz OSM-a, za provjeru „objekat u CG".

### 5.3 Spajanje izvora zgrada

`buildings` ostaje glavna tabela (Overture), a `buildings_emapa` dopuna. Pogled `v_buildings` vraća uniju, gdje eMapa ima prednost preko prostornog spoja (`ST_Contains` i preklop > 50 %). API `GET /buildings/at` i uvoz za 3D mapu idu kroz `v_buildings`.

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

```jsonc
// zahtjev
{
  "building_id": "overture_id?",         // ili polygon
  "polygon": { /* GeoJSON Polygon? */ },
  "roof_type": "flat|mono|gable",
  "tilt_deg": 30,                         // opciono; za ravan krov predloži optimum
  "aspect_deg": -10,                      // PVGIS konvencija; 0 = jug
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
    "area_m2": { "value": 128, "unit": "m²", "src": "voltis" },
    "usable_area_m2": { "value": 90, "unit": "m²", "src": "param:usable_factor" },
    "max_kwp": { "value": 15.3, "unit": "kWp", "src": "param:panel_wp_per_m2" },
    "aspect_deg": { "value": -10, "src": "overture|user|voltis" },
    "tilt_deg": { "value": 30, "src": "user|pvgis" },
    "centroid": [42.44, 19.26],
    "in_montenegro": true
  },
  "horizon": { "terrain": [/*36*/], "buildings": null, "combined": [/*36*/] },
  "production": {
    "kwp": { "value": 10, "src": "rules" },
    "kwh_year": { "value": 14200, "unit": "kWh", "src": "pvgis" },
    "kwh_month": { "value": [/*12*/], "unit": "kWh", "src": "pvgis" },
    "specific_yield": { "value": 1420, "unit": "kWh/kWp", "src": "pvgis" }
  },
  "recommendation": {
    "kwp": 10,
    "regime": "net_metering|net_billing|out_of_scope",
    "pack_eligible": true,
    "rules": [
      { "id": "R1", "fired": true, "title": "...", "explanation": "...", "basis": "naše pravilo iz čl. 68" }
    ],
    "warnings": []
  },
  "economics": {
    "investment": { "value": 10000, "unit": "EUR", "src": "param:price_per_kwp" },
    "savings_year": { "value": 1800, "unit": "EUR", "src": "voltis" },
    "payback_years": { "value": 5.6, "unit": "years", "src": "voltis" },
    "co2_kg_year": { "value": 5324, "unit": "kg", "src": "param:emission_factor" },
    "breakdown": { /* po mjesecima i po stavkama računa */ }
  },
  "sources": {
    "pvgis": { "label": "PVGIS 5.3 (EU JRC)", "url": "...", "date": "2026-12-04", "needs_source": false },
    "param:price_per_kwp": { "label": "Solari 5000+", "url": "...", "date": "2024-12", "needs_source": true }
  }
}
```

### 6.3 Ostali endpointi

Lista i putanje su u §10 SPEC-a. Dopune:

- `GET /api/geocode?q=` radi **prvo preko lokalne tabele `addresses` (eMapa)**, pa Nominatim ako nema pogodka.
- `GET /api/buildings/at?lat&lng` čita `v_buildings`.
- `POST /api/roofs/{id}/production` prima `{day, kwh}` ili `{csv: "date,kWh\n..."}`; vraća **pregled** prije upisa (`dryRun=true`).

### 6.4 pv-engine

Isti za prognozu i satelit, bez spoljnih poziva, bez konstanti u kodu.

```python
# POST /simulate
{
  "roofs": [
    {"id": "...", "cell": "42.4375_19.2625", "lat": 42.44, "lon": 19.26,
     "tilt": 30, "aspect": 0, "kwp": 5, "gamma_pdc": -0.0035, "loss": 0.14,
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
├─ emapa_browser/          tok emapa-import (Playwright + pravi Chrome; samo addresses + streets)
├─ load_buildings.sh       tok buildings-import
├─ build_pmtiles.sh        tok buildings-import
tests/
├─ Contract/               A (ugovori, uvijek uz .skip('tok: X'))
├─ Fixtures/sources/       A (snimljeni odgovori izvora)
resources/js/
├─ types/contracts.ts      A
├─ fixtures/*.json         A
├─ stores/                 A
├─ components/ui, source-badge, layouts   A
├─ pages/<modul>/          tok
└─ features/<modul>/       tok
```

**Pravilo:** svaki fajl ima jednog vlasnika. Ako tok misli da mu treba izmjena nečeg što je u vlasništvu A, javlja Petru preko `hc send`.

## 8. Faze i tokovi

### Faza A — ugovori i temelj (Petar, danas)

1. Instalirati **PostGIS** (`brew install postgis`), **DuckDB**, **tippecanoe**; `CREATE EXTENSION postgis` u bazama `voltis` i `voltis_testing`.
2. Dodati biblioteke: `maplibre-gl`, `pmtiles`, `terra-draw`, `zustand`, `recharts`, `pdf-lib`, `jszip`, `date-fns` (NPM); `league/csv` (Composer). Podesiti vitest bez `--legacy-peer-deps`. U `tests/Pest.php` uključiti `Http::preventStrayRequests()`.
3. `composer run dev` dopuniti sa `schedule:work` i `uv run uvicorn pv_engine.main:app --port 8001`.
4. **Migracije i modeli** (cijeli §5 ovog dokumenta + §9 SPEC-a).
5. **Seederi:** `parameters` (sve ključeve iz §6–8 SPEC-a, nepotvrđene sa `needs_source=true`), `montenegro_border` (GeoJSON), demo krovovi (§8 ovog dokumenta).
6. **Prazne servisne klase** sa potpisima i `NotImplemented` izuzecima.
7. **Prazni job-ovi** `FetchHourlySeries`, `RecalibrateRoofs`, `RefreshAssessments`.
8. **Ugovorni testovi** za svaki endpoint sa `->skip('tok: X')`, uz fixture iz `tests/Fixtures/sources/`.
9. **TS tipovi i fixtures** za sve odgovore API-ja; `useMapStore`, `useAssessmentStore`.
10. **Shell UI:** stranice (prazne) i layout; `<SourceBadge>` komponenta.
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
| `emapa-import` | `stream/emapa-import` | – (samostalno preuzima; Petar jednom popuni `.env` sa UA i kolačićem) | 6.12. |
| `map` | `stream/map` | `buildings-import` (pmtiles) | 7.12. |
| `auth-roofs` | `stream/auth-roofs` | `series` (prvo povlačenje) | 7.12. |

### Faza B, talas 2

| Tok | Čeka | Rok |
|---|---|---|
| `pvgis-assess` | `roof-geometry`, `rules`, `economics` | 7.12. |
| `geocode-sources` | `emapa-import` | 7.12. |
| `assess-ui` | – (fixtures) | 7.12. |
| `monitoring-api` | `series` | 8.12. |
| `monitoring-ui` | – (fixtures) | 8.12. |

### Faza B, talas 3

| Tok | Čeka | Rok |
|---|---|---|
| `chat` | `map`, `assess-ui` | 9.12. |
| `cedis-pack` | `pvgis-assess` | 9.12. |

### Faza C (Petar i 1–2 agenta)

- spajanje svih grana u `main` (redom iz tabela iznad);
- end-to-end testovi;
- `voltis:control-group` (kontrolna grupa od 20 krovova);
- sigurnost (throttle, CSRF, policy testovi);
- README, atribucije, provjera linkova;
- predaja Petru za deploy, najkasnije 10.12. (deploy radi Petar).

## 9. Demo krovovi

Seed (`DemoRoofsSeeder`) upisuje 7 krovova koji pripadaju demo korisniku (email iz `.env`: `VOLTIS_DEMO_EMAIL`). Obrisi se uzimaju iz OSM-a (Overpass) jednom, u Fazi A, i čuvaju kao GeoJSON u `database/seeders/data/demo_roofs.geojson`, da seed ne ide na mrežu. `FetchHourlySeries` ih počinje pratiti odmah, da imamo 6 dana istorije za odbranu.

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
- CSP: dozvoljeni `tile.openstreetmap.org`, `tiles.openfreemap.org`, `*.amazonaws.com` (terrain), `emapa.me` (atribucija), `*.open-meteo.com`, `re.jrc.ec.europa.eu`.
- Nikad shell poziv sa korisničkim unosom.

## 12. Otvoreno (ide u `parameters` sa `needs_source=true`)

Ostaje iz SPEC §20. Tim ih potvrđuje do predaje. Posebno:

- EPCG VT/NT cijene za 2026. i REGAGEN mrežarina;
- emisioni faktor (IFI 0,83 ili prosjek mreže 0,26–0,36);
- `usable_factor`, `panel_wp_per_m2`, `gamma_pdc`, `assumed_building_height`;
- popusti EPCG (38 % i 21,5 %);
- domen, VPS, SMTP.
