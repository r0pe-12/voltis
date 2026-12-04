# Planovi implementacije — indeks

Spec: `docs/superpowers/specs/2026-12-04-voltis-design.md` (+ `docs/SPEC.md`). Dizajn: `docs/design/` (`export/*.png`, `tokens.json`, `MOTION.md`, `data/real-data.json`).

| Plan | Fajl | Talas |
|---|---|---|
| Faza A — temelj i ugovori | `2026-12-04-faza-a-temelj.md` | prije svih |
| Orkestracija | `2026-12-04-orkestracija.md` | cijelo vrijeme |
| Tok `<ime>` | `2026-12-04-tok-<ime>.md` | po tabeli ispod |

## Tokovi Faze B

Svaki tok radi u svom worktree-ju (`.worktrees/<ime>`, grana `stream/<ime>`, baza `voltis_<ime>` i `voltis_<ime>_testing`). Tok mijenja **samo** fajlove iz kolone „Vlasnik nad"; zajedničke fajlove Faze A samo čita (vidi Global Constraints u planu Faze A).

| Tok | Talas | Vlasnik nad | Implementira ugovore (Faza A Task 7/9) | Čeka (za stvarnu integraciju) | Ekrani dizajna |
|---|---|---|---|---|---|
| `pv-engine` | 1 | `pv-engine/pv_engine/` osim `schemas.py`, `pv-engine/tests/` | `POST /simulate`, `POST /validate` | – | – |
| `series` | 1 | `app/Services/Sources/OpenMeteo/`, `app/Services/Sources/PvEngine/`, `app/Services/Series/`, `tests/Feature/Series/` | `OpenMeteoClient`, `PvEngineClient`, `SeriesFetcher` | `pv-engine` | – |
| `roof-geometry` | 1 | `app/Services/Roof/`, `tests/Feature/Roof/` | `RoofGeometry`, `HorizonBuilder` | – (PVGIS i susjedi preko ugovora) | – |
| `rules` | 1 | `app/Services/Rules/`, `tests/Unit/Rules/`, `tests/Feature/Rules/` | `ExpertSystem` | – | – |
| `economics` | 1 | `app/Services/Economics/`, `tests/Feature/Economics/` | `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter` | – | – |
| `buildings-import` | 1 | `public/tiles/` (van gita), `scripts/overture_import.sql`, `scripts/load_buildings.sh`, `scripts/build_pmtiles.sh`, `docs/reports/`, `app/Services/Buildings/`, `app/Http/Controllers/Api/Buildings/`, `routes/api/buildings.php`, `app/Console/Commands/Buildings/`, `tests/Feature/Buildings/` | `BuildingRepository`, `GET /api/buildings/at` | `emapa` (preko ugovora) | – |
| `emapa` | 1 | `app/Services/Sources/Emapa/`, `app/Console/Commands/Emapa/`, `tests/Feature/Emapa/` | `EmapaClient`, komanda `voltis:import-emapa` | – | – |
| `map` | 1 | `resources/js/pages/map/`, `resources/js/features/map/` | stranica `/mapa`, `useMapStore.registerFlyTo` | `buildings-import` (pločice) | `mapa-*` |
| `auth-roofs` | 1 | `app/Http/Controllers/Auth/`, `app/Http/Requests/Auth/`, `app/Http/Requests/Roofs/`, `app/Services/Auth/`, `app/Services/SavedRoofs/`, `resources/js/features/auth/`, `app/Http/Controllers/Api/Roofs/`, `app/Http/Controllers/Api/Account/`, `app/Policies/`, `app/Mail/`, `resources/views/mail/`, `routes/api/roofs.php`, `routes/web/auth.php`, `resources/js/pages/auth/`, `tests/Feature/Auth/`, `tests/Feature/Roofs/` | magic link, `/api/roofs*`, `/api/account` | `series` (prvo povlačenje) | `prijava-*` |
| `landing` | 1 | `resources/js/pages/landing/`, `resources/js/features/landing/`, `public/landing/`, `app/Http/Controllers/Api/Landing/`, `routes/api/showcase.php`, `docs/design/ASSETS.md`, `tests/Feature/Landing/` | stranica `/`, `GET /api/public/showcase` | `series` (stvarni podaci) | `landing-*` |
| `pvgis-assess` | 2 | `app/Services/Sources/Pvgis/`, `app/Services/Assessment/`, `app/Http/Controllers/Api/Assessment/`, `app/Http/Requests/Assessment/`, `routes/api/assess.php`, `app/Console/Commands/Assessment/`, `tests/Feature/Assessment/` | `PvgisClient`, `AssessmentService`, `POST /api/assess`, `/pack` | `roof-geometry`, `rules`, `economics` | – |
| `geocode-sources` | 2 | `app/Services/Sources/Nominatim/`, `app/Services/Geocoding/`, `app/Http/Controllers/Api/Geocode/`, `app/Http/Controllers/Api/Sources/`, `routes/api/geocode.php`, `resources/js/pages/sources/`, `resources/js/features/sources/`, `tests/Feature/Geocoding/` | `NominatimClient`, `Geocoder`, `/api/geocode`, `/api/parameters`, stranica `/izvori` | `emapa` (tabele) | `izvori-*` |
| `assess-ui` | 2 | `resources/js/pages/assess/`, `resources/js/features/assess/` | stranice `/procjena`, `/procjena/{id}` | – (primjeri) | `detalji-krova-*`, `procjena-*`, `stanje-ucitavanje-*`, `stanje-izvor-nedostupan-*` |
| `monitoring-api` | 2 | `app/Http/Controllers/Api/Monitoring/`, `app/Http/Requests/Monitoring/`, `app/Services/Monitoring/`, `routes/api/monitoring.php`, `tests/Feature/Monitoring/` | `Calibrator`, `/forecast`, `/daily`, `/production` | `series` | – |
| `monitoring-ui` | 2 | `resources/js/pages/monitoring/`, `resources/js/features/monitoring/` | stranice `/moj-krov*` | – (primjeri) | `moj-krov-*`, `unos-proizvodnje-*`, `stanje-prazno-*` |
| `chat` | 3 | `resources/js/components/chat-panel.tsx`, `resources/js/features/chat/` | `<ChatPanel>` oba izgleda | `map`, `assess-ui` | `mapa-chat-otvoren-*`, chat u `ds-komponente` i `landing-*` |
| `cedis-pack` | 3 | `resources/js/pages/pack/`, `resources/js/features/pack/`, `app/Http/Controllers/Api/Packs/`, `app/Http/Requests/Packs/`, `app/Services/Packs/`, `routes/api/packs.php`, `tests/Feature/Packs/` | stranica `/dokumentacija/{id}`, `/api/packs*` | `pvgis-assess` | `dokumentacija-cedis-*` |

## Pravila za pisce planova tokova

1. Koristi skill `superpowers:writing-plans` (zaglavlje, Global Constraints, Review Focus, zadaci sa TDD koracima).
2. Pročitaj: `docs/SPEC.md`, dizajn spec, **plan Faze A** (ugovori su zaključani — imena, potpisi, rute, primjeri), za UI tokove `docs/design/export/` (pogledaj slike), `docs/design/tokens.json`, `docs/design/MOTION.md`, `docs/design/data/real-data.json` i primjere u Fazi A Task 9.
3. **Ne mijenjaj ugovore.** Ako ugovor Faze A nije dovoljan, na vrh plana dodaj sekciju „Zahtjev za izmjenu ugovora" (šta, zašto, minimalno) — orkestrator odlučuje prije pokretanja.
4. Plan pretpostavlja da je Faza A gotova (tag `faza-a`) i da orkestrator već napravio worktree, bazu i `.env`/`.env.testing`. Prvi zadatak toka je provjera tog okruženja (testovi Faze A prolaze u worktree-ju).
5. Svaki zadatak: tačni fajlovi (samo iz kolone „Vlasnik nad"), potpisi, testovi sa tačnim vrijednostima iz speca i `real-data.json`, komanda i očekivani rezultat, commit.
6. Posljednji zadatak svakog toka: skida `->skip('tok: <ime>')` sa svojih ugovornih testova i briše svoje redove (`// tok: <ime>`) iz dataset-a u `tests/Feature/Foundation/ContainerTest.php` — to su jedine dozvoljene izmjene fajlova Faze A; provjere `php artisan test --compact`, `vendor/bin/pint --dirty --format agent`, `vendor/bin/phpstan analyse`, (frontend) `npm run types:check`, `npm run test`, `npm run build`, (pv-engine) `uv run pytest`; javlja `hc send t151 "tok <ime>: gotovo, <grana>, <kratko>"`.
7. Tekst za korisnike na crnogorskom (ijekavica), na landingu bez stručnih izraza; kod na engleskom.
8. Plan pišeš na crnogorskom (identifikatori na engleskom), u `docs/superpowers/plans/2026-12-04-tok-<ime>.md`. Ne mijenjaš nijedan drugi fajl i ne commituješ.
