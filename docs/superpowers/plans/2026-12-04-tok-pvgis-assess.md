# Tok `pvgis-assess` — PVGIS klijent i procjena krova — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Popuniti ugovore `PvgisClient` i `AssessmentService` i endpointe `POST /api/assess` i `GET /api/assessments/{assessment}/pack`, tako da jedan zahtjev spoji geometriju krova, horizont, PVGIS proizvodnju, ekspertni sistem, isplativost i CO₂ u jednu sačuvanu procjenu sa izvorom uz svaki broj.

**Architecture:** `HttpPvgisClient` (`app/Services/Sources/Pvgis/`) zove PVGIS 5.3 sa servera, kešira uspješne odgovore 30 dana i pri padu baca `SourceUnavailable`. Procjena ide kroz tri sloja u `app/Services/Assessment/`. `RoofSubjectResolver` od zahtjeva pravi „predmet" (obris, izvor obrisa, katastarska površina, visina zgrade, ključ za isključenje). `RoofAssessor` od predmeta pravi krov: geometrija, azimut, nagib, horizont, iskoristiva površina i maksimalna snaga. `PvgisAssessmentService` zatim radi PVGIS za 1 kWp, pravila, isplativost i CO₂ i upisuje `Assessment`. JSON za klijenta prave `AssessmentPresenter` i `PackPresenter`, a kontroleri su tanki. PVGIS se zove za 1 kWp, a proizvodnja se skalira preporučenom snagom. Zato keš po `(lat, lng, nagib, azimut, gubici, horizon_hash)` važi za svaku snagu.

**Tech Stack:** PHP 8.4, Laravel 13 (HTTP klijent sa `retry`, `Cache`, Form Request), Pest 5, PostgreSQL 18 + PostGIS, Larastan nivo 7.

**Spec:** `docs/SPEC.md` §5 (PVGIS red), §5.1, §5.2, §6.1, §6.2, §6.3, §7, §8, §10, §11 (`RefreshAssessments`), §13 (paket), §15 (NFR-2, NFR-3, NFR-7), §16; `docs/superpowers/specs/2026-12-04-voltis-design.md` §1 t. 2, §4, §5.3, §6.1, §6.2 (centralni ugovor), §6.4 (`voltis:validate`), §10, §11. Ugovori: plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md`, Task 3–9. Servisi koje tok spaja: `2026-12-04-tok-roof-geometry.md`, `2026-12-04-tok-rules.md`, `2026-12-04-tok-economics.md`. Podaci: `docs/design/data/real-data.json` (krov 2090/144) i `tests/Fixtures/sources/{pvgis_roof,pvgis_horizon}.json`. Ekrani: `docs/design/export/procjena-1440.png` i `stanje-izvor-nedostupan-1440.png`.

## Zahtjev za izmjenu ugovora — riješeno (4.12.)

Sve tačke je orkestrator odlučio 4.12. i upisao u Fazu A i dizajn spec. Plan ih izvršava bez uslova, a Task 1 Step 3–4 provjerava da su u kodu.

1. **eMapa zgrada u zahtjevu procjene.** `AssessRequest` i `AssessInput` imaju `emapa_building_id`. U `AssessInput` je to drugo polje, `?int $emapaBuildingId`, **bez** podrazumijevane vrijednosti (Faza A Task 7). `polygon` je dozvoljen uz `emapa_building_id`, a zabranjen samo uz `building_id`, jer mapa, assess-ui i chat za eMapa zgradu šalju oba. Tada je obris iz zahtjeva, a katastarska površina, visina `h` i parcela iz keširanog reda `buildings_emapa`. Bez `polygon` i obris je iz tog reda. Tok ne zove eMapu.
2. **`stale` i `fetched_at` u odgovoru procjene.** Ključevi na vrhu: `"stale"` (`boolean`) i `"fetched_at"` (`string`, ISO 8601 UTC sa `Z`).
   *Zašto:* dizajn spec §10 i NFR-3 traže da se, kad PVGIS ne odgovori, vrati sačuvan rezultat „sa `stale: true` i `fetched_at`". To prikazuje ekran `stanje-izvor-nedostupan`.
3. **Oblik `pack.json` — ovo je ugovor** (dijele ga ovaj tok i `cedis-pack`):

   ```json
   {
     "assessment_id": "9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10",
     "eligible": true,
     "regime": "net_metering",
     "building_type": "house",
     "location": { "value": "Podgorica", "src": "emapa" },
     "parcel_no": { "value": "2090/144", "src": "emapa" },
     "cadastral_municipality": { "value": "Podgorica III", "src": "emapa" },
     "centroid": [42.43226, 19.27724],
     "in_montenegro": true,
     "installed_kw": { "value": 3.9, "unit": "kW", "src": "rules" },
     "connection_kw": { "value": 11, "unit": "kW", "src": "user" },
     "phases": 3,
     "kwh_year": { "value": 4994, "unit": "kWh", "src": "pvgis" },
     "kwh_month": { "value": [246, 273, 409, 468, 533, 569, 620, 578, 460, 374, 244, 219], "unit": "kWh", "src": "pvgis" },
     "cedis_decision_days": { "value": 30, "unit": "days", "src": "param:cedis_decision_days" },
     "assessed_at": "2026-12-04T09:45:49Z",
     "sources": {
       "user": { "label": "…", "url": null, "date": null, "needs_source": false },
       "emapa": { "label": "…", "url": "…", "date": "…", "needs_source": false }
     }
   }
   ```

   Stalni tekst obrasca ostaje u frontendu `cedis-pack`, jer nije podatak procjene: „sunce", „g) fotogeni sa invertorom", „paralelan rad sa mrežom", „0,4 kV" i podnožje 153-DEV. Polje bez podatka ima `{"value": null, "src": "user"}` i popunjava ga korisnik u pregledaču. Vrijednosti unosa u `sources` Faza A uzima iz `Sources::collect` (`"…"` ovdje samo čuva mjesto); bar jedan unos ima `url: null` i `date: null`, pa ugovorni helper prima oba oblika (svaka vrijednost odgovora mora odgovarati obliku bar jedne vrijednosti rječnika u primjeru — odluka N18).
4. **`AssessmentService::refreshStale(): int`.** Interfejs ima ovu metodu, a tijelo `RefreshAssessments::handle` je `$service->refreshStale();`.
   *Zašto:* posao sedmično obnavlja procjene starije od 30 dana (SPEC §11).
5. **`GET /api/assessments/{assessment}`** (ime `api.assessments.show`, bez middleware-a, primjer `assess.json`). Rutu i prazan kontroler `Api\Assessment\ShowAssessmentController` pravi Faza A; tok popunjava tijelo kontrolera.
   *Zašto:* stranice `/procjena/{assessment}` i `/dokumentacija/{assessment}` dobijaju samo id.
6. **Procjena bez preporučene snage.** `id` je uvijek `string` (uuid), `assessments.kwp > 0`, a procjena se uvijek upisuje (dizajn spec §6.3). Dizajn spec §6.3 propisuje i oba odbijanja: 422 na `consumption.value` sa T1 kad se iznos računa još ne može pretvoriti u kWh, i 422 sa T5 (tekst upozorenja R3) kad je potrošnja premala za sistem (rules R3 vraća `kwp = null`, npr. 50 kWh/god). U oba slučaja ništa se ne upisuje.

## Odluke orkestratora po pregledu planova (4.12.)

- `ConsumptionConverter::toAnnualKwh` prima i `connectionKw` (iz `AssessInput::$connectionKw`).
- **`inputs` u odgovoru.** `AssessResponse` (POST i `GET /api/assessments/{id}`) nosi `inputs` = tačno tijelo `AssessRequest` (isto što i `assessments.inputs`). Vraća ga `AssessmentPresenter::present()`.
- **`assess.request.json` je zakucan u Fazi A:** `building_id: null`, `emapa_building_id: 173393`, `polygon` = `roof.outline_lonlat` iz `real-data.json` (7 decimala), `roof_type: "gable"`, `tilt_deg: null` i `aspect_deg: null` (korisnik ih nije dirao), `consumption: {kind: "kwh_year", value: 5000, values: null}`, `connection_kw: 11`, `phases: 3`, `has_discount: false`, `building_type: "house"`, sva četiri `overrides` `null`.
- **`src: user` samo za ono što je korisnik poslao.** Frontend šalje `aspect_deg` samo kad je korisnik okrenuo strelicu, a `tilt_deg` samo kad ga je dirnuo. Bez njih strana krova dolazi iz Overture `roof_direction` (`overture`) ili iz obrisa (`voltis`), a nagib iz PVGIS optimuma za ravan krov (`pvgis`) ili iz `default_tilt_sloped` (`param:default_tilt_sloped`).
- **Istočna i zapadna varijanta (SPEC §7 R6).** `recommendation.variants` je lista `{side: 'istok' | 'zapad', aspect_deg: number, kwh_year: Sourced<number>}`, prazna kad R6 ne važi. Računa je ovaj tok: `kwh_year = round(kwh_year procjene × OrientationFactor::forAspect(-90) ÷ OrientationFactor::forAspect(trenutni aspect))` za istok, odnosno `forAspect(90)` za zapad; izvor varijante je `param:orientation_yield_east_30` odnosno `param:orientation_yield_west_30` (odluka N12 — ova formula važi i kad krov ne gleda na jug). `App\Support\OrientationFactor` pravi Faza A (Task 5, instanca koja se injektuje). Lista se čuva u `rules_fired.variants`.
- **Van Crne Gore cijeli `economics` je `null`**, i u odgovoru i u koloni, uključujući `breakdown`. Voltis računa po crnogorskim propisima i cijenama (R4), pa za taj krov nema investicije, uštede ni CO₂. Kalkulatori uštede i CO₂ se tada ne zovu.
- **Oblici JSON kolona i primjer `assess.json` su ugovor ovog plana** (sekcija ispod). Faza A ih koristi u `AssessmentFactory::showcase()`, u seed-u i u `resources/js/fixtures/assess.json`.
- **Ugovorni testovi.** Pripremu za `api.assess`, `api.assessments.show` i `api.assessments.pack` propisuje i piše Faza A Task 9. Tok samo skida `skip`.
- **Ugovorni helper** `expectMatchesContract` (Faza A, globalna funkcija u `tests/Pest.php` → `Tests\Support\Contract::assertMatches`):
  - ključevi i tipovi se porede rekurzivno, a `int` i `float` su isti tip;
  - `null` u primjeru dozvoljava bilo šta, a `null` u odgovoru prolazi samo gdje je i u primjeru `null`;
  - rječnici sa dinamičkim ključevima (`sources`) porede samo oblik vrijednosti: svaka vrijednost u odgovoru mora odgovarati obliku bar jedne vrijednosti tog rječnika u primjeru (N18);
  - prazan niz u odgovoru prolazi, a svaki element nepraznog niza mora odgovarati obliku bar jednog elementa niza u primjeru.

## Ugovor: primjer `assess.json` i oblici JSON kolona

Primjer je stvaran ishod ugovornog zahtjeva `assess.request.json` (krov 2090/144, eMapa zgrada 173393, pripremu propisuje Faza A Task 9). Strana krova je 55 (orijentisani omotač, tok roof-geometry), a nagib je podrazumijevani za kosi krov. Proizvodnja je iz `tests/Fixtures/sources/pvgis_roof.json`. Parametri su seed P1 (Faza A Task 6): `usable_factor` 0,70 i `panel_wp_per_m2` 225 daju `usable_area_m2` 112,0 m² (159,93 × 0,70) i `max_kwp` 25,2 kWp, pa R2 može da se provjeri. Tarife su potvrđene, pa su ušteda i povrat izračunati po planu `economics` (P4; brojevi iz `python3 docs/superpowers/plans/review/economics_reference.py`, slučaj `cases.showcase_seed`): investicija 3,9 × 1.300 = 5.070 €, ušteda 508,23 €/god, povrat 10,0 godina, CO₂ 4.994 × 0,739 = 3.691 kg. Tekstovi pravila su iz plana `rules` (Task 3–5). Ako se tamo razlikuju, važi plan `rules`, jer ugovorni test provjerava samo oblik.

```json
{
  "id": "9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10",
  "inputs": {
    "building_id": null,
    "emapa_building_id": 173393,
    "polygon": { "type": "Polygon", "coordinates": [[[19.2772361, 42.4323531], [19.2773565, 42.4322291], [19.2772613, 42.4321798], [19.2772139, 42.43223], [19.2771435, 42.4323044], [19.2772361, 42.4323531]]] },
    "roof_type": "gable",
    "tilt_deg": null,
    "aspect_deg": null,
    "consumption": { "kind": "kwh_year", "value": 5000, "values": null },
    "connection_kw": 11,
    "phases": 3,
    "has_discount": false,
    "building_type": "house",
    "overrides": { "kwp": null, "price_per_kwp": null, "usable_factor": null, "panel_wp_per_m2": null }
  },
  "roof": {
    "area_m2": { "value": 159.93, "unit": "m²", "src": "emapa" },
    "usable_area_m2": { "value": 112, "unit": "m²", "src": "param:usable_factor" },
    "max_kwp": { "value": 25.2, "unit": "kWp", "src": "param:panel_wp_per_m2" },
    "aspect_deg": { "value": 55, "src": "voltis" },
    "tilt_deg": { "value": 30, "src": "param:default_tilt_sloped" },
    "centroid": [42.43226, 19.27724],
    "in_montenegro": true
  },
  "horizon": {
    "terrain": [3.8, 4.1, 2.8, 3.1, 4.5, 5.0, 4.6, 5.3, 5.3, 5.0, 4.9, 3.2, 3.1, 2.9, 2.4, 1.1, 1.1, 1.1, 1.1, 1.8, 1.5, 1.1, 1.2, 1.2, 1.5, 1.9, 1.9, 1.9, 2.3, 2.0, 2.3, 1.6, 1.9, 2.3, 3.1, 3.5],
    "buildings": null,
    "combined": [3.8, 4.1, 2.8, 3.1, 4.5, 5.0, 4.6, 5.3, 5.3, 5.0, 4.9, 3.2, 3.1, 2.9, 2.4, 1.1, 1.1, 1.1, 1.1, 1.8, 1.5, 1.1, 1.2, 1.2, 1.5, 1.9, 1.9, 1.9, 2.3, 2.0, 2.3, 1.6, 1.9, 2.3, 3.1, 3.5]
  },
  "production": {
    "kwp": { "value": 3.9, "src": "rules" },
    "kwh_year": { "value": 4994, "unit": "kWh", "src": "pvgis" },
    "kwh_month": { "value": [246, 273, 409, 468, 533, 569, 620, 578, 460, 374, 244, 219], "unit": "kWh", "src": "pvgis" },
    "specific_yield": { "value": 1280.4, "unit": "kWh/kWp", "src": "pvgis" }
  },
  "recommendation": {
    "kwp": 3.9,
    "regime": "net_metering",
    "pack_eligible": true,
    "rules": [
      { "id": "R1", "fired": true, "title": "Snaga prati godišnju potrošnju", "explanation": "5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.", "basis": "naše zaključivanje iz čl. 68" },
      { "id": "R2", "fired": false, "title": "Krov ograničava snagu", "explanation": "Ne važi: krov prima do 25,2 kWp, a ciljna snaga je 3,9 kWp.", "basis": "geometrija" },
      { "id": "R3", "fired": false, "title": "Priključna snaga ograničava", "explanation": "Ne važi: 3,9 kW je manje od priključne snage (11 kW).", "basis": "Zakon o OIE čl. 62 st. 1" },
      { "id": "R4", "fired": true, "title": "Do 16 kW: neto mjerenje", "explanation": "Pojednostavljeni postupak; CEDIS odlučuje u roku od 30 dana.", "basis": "čl. 62, 64, 66, 68" },
      { "id": "R5", "fired": false, "title": "Od 16 do 50 kW: neto obračun", "explanation": "Ne važi: 3,9 kW je do 16 kW.", "basis": "čl. 69" },
      { "id": "R6", "fired": false, "title": "Strana krova je nepovoljna", "explanation": "Ne važi: voda gleda 55° od juga (do 90°).", "basis": "naše pravilo" },
      { "id": "R7", "fired": false, "title": "Zajednički kupac-proizvođač", "explanation": "Ne važi: objekat nije stambena zgrada sa više stanova.", "basis": "čl. 71" },
      { "id": "R8", "fired": false, "title": "Popust na struju", "explanation": "Ne važi: nemaš popust na struju.", "basis": "EPCG popusti" },
      { "id": "R9", "fired": true, "title": "Snaga u granicama priključka", "explanation": "3,9 kW ne prelazi priključnu snagu (11 kW).", "basis": "čl. 62 st. 1" },
      { "id": "R10", "fired": true, "title": "Možeš dobiti paket dokumenata", "explanation": "Snaga je do 16 kW i objekat je u Crnoj Gori.", "basis": "čl. 62 st. 4; 153-DEV t. 2" },
      { "id": "R11", "fired": false, "title": "Monofazni priključak", "explanation": "Ne važi: priključak je trofazni.", "basis": "čl. 62 st. 4" },
      { "id": "R12", "fired": false, "title": "Zajedničko djelovanje u zgradi", "explanation": "Ne važi: objekat nije stambena zgrada sa više stanova.", "basis": "Pravilnik 3.6.2026, čl. 9, 20–22" }
    ],
    "warnings": [],
    "variants": []
  },
  "economics": {
    "investment": { "value": 5070, "unit": "EUR", "src": "param:price_per_kwp" },
    "savings_year": { "value": 508.23, "unit": "EUR", "src": "voltis" },
    "payback_years": { "value": 10, "unit": "years", "src": "voltis" },
    "co2_kg_year": { "value": 3691, "unit": "kg", "src": "param:emission_factor_ifi" },
    "breakdown": {
      "regime": "net_metering",
      "status": "complete",
      "valid_on": "2027-01-03",
      "unconfirmed": [],
      "nt_share": 0.142857,
      "kwh": { "production": 4994, "consumption": 5000, "self_covered": 3913.3, "surplus": 1079.7 },
      "items": { "energy": 186.45, "network_fee": 122.83, "network_losses_fee": 57.34, "oie_fee": 6.62, "surplus_energy": 56.6, "discount": 0, "vat": 78.38 },
      "discount": { "applied": false, "key": null, "rate": null },
      "months": [
        { "month": 1, "kwh": 246, "savings": 36.12 }, { "month": 2, "kwh": 273, "savings": 36.36 },
        { "month": 3, "kwh": 409, "savings": 94.18 }, { "month": 4, "kwh": 468, "savings": 38.1 },
        { "month": 5, "kwh": 533, "savings": 38.68 }, { "month": 6, "kwh": 569, "savings": 39 },
        { "month": 7, "kwh": 620, "savings": 39.45 }, { "month": 8, "kwh": 578, "savings": 39.08 },
        { "month": 9, "kwh": 460, "savings": 38.03 }, { "month": 10, "kwh": 374, "savings": 37.26 },
        { "month": 11, "kwh": 244, "savings": 36.1 }, { "month": 12, "kwh": 219, "savings": 35.88 }
      ]
    }
  },
  "sources": {
    "voltis": { "label": "…", "url": null, "date": null, "needs_source": false },
    "pvgis": { "label": "…", "url": "…", "date": "2026-12-04", "needs_source": false }
  },
  "stale": false,
  "fetched_at": "2026-12-04T09:45:49Z"
}
```

`sources` u fixture-u Faza A puni izlazom `Sources::collect` nad svim ključevima ovog ishoda: `emapa`, `param:cedis_decision_days`, `param:consumption_nt_share`, `param:default_tilt_sloped`, `param:emission_factor_ifi`, `param:energy_price_nt`, `param:energy_price_vt`, `param:network_fee_nt`, `param:network_fee_vt`, `param:network_losses_fee_nt`, `param:network_losses_fee_vt`, `param:nt_share_sunday`, `param:oie_fee`, `param:oie_free_kwh_month`, `param:panel_wp_per_m2`, `param:price_per_kwp`, `param:prosumer_max_kw`, `param:simplified_max_kw`, `param:usable_factor`, `param:vat_rate`, `pvgis`, `rules`, `voltis`. Bar jedan unos ima `url: null` i `date: null` (odluka N18; redosljed ključeva nije bitan). `sources.pvgis.date` je datum iz `fetched_at`.

Oblici kolona tabele `assessments` (isti ishod; `AssessmentFactory::showcase()` i seed upisuju tačno ovo):

- **`roof_geometry`** = blok `roof` iz primjera i još tri ključa. `roof_height_m` je cijeli `null` kad visina nije poznata. `aspect_method` je `RoofAnalysis::$aspectSource`. `horizon_source_keys` je `HorizonResult::$sourceKeys`:

  ```json
  {
    "area_m2": { "value": 159.93, "unit": "m²", "src": "emapa" },
    "usable_area_m2": { "value": 112, "unit": "m²", "src": "param:usable_factor" },
    "max_kwp": { "value": 25.2, "unit": "kWp", "src": "param:panel_wp_per_m2" },
    "aspect_deg": { "value": 55, "src": "voltis" },
    "tilt_deg": { "value": 30, "src": "param:default_tilt_sloped" },
    "centroid": [42.43226, 19.27724],
    "in_montenegro": true,
    "roof_height_m": { "value": 12, "unit": "m", "src": "emapa" },
    "aspect_method": "oriented_envelope",
    "horizon_source_keys": ["pvgis"]
  }
  ```

- **`rules_fired`** = tačno blok `recommendation` iz primjera: `{kwp, regime, pack_eligible, rules: [{id, fired, title, explanation, basis}] (12, R1…R12), warnings: list<string>, variants: list<{side, aspect_deg, kwh_year}>}`.
- **`economics`** = blok `economics` iz primjera i još `source_keys` (`Economics::$sourceKeys`, redom kako ih vrati kalkulator). Za krov van Crne Gore kolona je `NULL`:

  ```json
  "source_keys": ["param:price_per_kwp", "param:simplified_max_kw", "param:prosumer_max_kw", "param:cedis_decision_days", "param:nt_share_sunday", "param:consumption_nt_share", "param:energy_price_vt", "param:energy_price_nt", "param:network_fee_vt", "param:network_fee_nt", "param:network_losses_fee_vt", "param:network_losses_fee_nt", "param:oie_fee", "param:oie_free_kwh_month", "param:vat_rate", "voltis"]
  ```

## Global Constraints

- Tok mijenja samo `app/Services/Sources/Pvgis/`, `app/Services/Assessment/`, `app/Http/Controllers/Api/Assessment/`, `app/Http/Requests/Assessment/`, `routes/api/assess.php`, `app/Console/Commands/Assessment/` i `tests/Feature/Assessment/`. Izuzeci po README pravilu 6: redovi `// tok: pvgis-assess` u `tests/Feature/Foundation/ContainerTest.php` i `->skip('tok: pvgis-assess')` u `tests/Feature/Contract/*`.
- Ugovori i servisi drugih tokova se samo koriste: `RoofGeometry`, `HorizonBuilder` (roof-geometry), `ExpertSystem` (rules), `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter` (economics), `PvEngineClient` (series). Ako se njihovo ponašanje razlikuje od ovog plana, tok staje i javlja (`hc send t151`), a tuđi kod ne mijenja.
- „Nema konstanti u kodu" (SPEC §0.4). Brojevi dolaze iz `parameters`: `system_loss`, `usable_factor`, `panel_wp_per_m2`, `default_tilt_sloped`, `floor_height`, `assumed_building_height`, `cedis_decision_days`, `gamma_pdc`, `albedo`, `faiman_u0`, `faiman_u1` i `orientation_yield_*` (preko `OrientationFactor`). U kodu smiju stajati samo operativne vrijednosti: PVGIS adresa i verzija API-ja (`https://re.jrc.ec.europa.eu/api/v5_3/`), keš 30 dana, 2 ponovna pokušaja na 500 ms, vremenska ograničenja zahtjeva i starost 30 dana za `refreshStale` (SPEC §11).
- „Nema izmišljenih vrijednosti" (SPEC §0.3). Parametar bez vrijednosti daje `null` do UI-ja. Kad PVGIS ne odgovori, vraća se samo raniji stvarni rezultat za isti unos (`stale: true`), inače 503. Neprepoznat odgovor izvora je `SourceUnavailable`, nikad nula.
- Konvencije (dizajn spec §4): aspect 0 = jug, −90 = istok, 90 = zapad, ±180 = sjever. PVGIS `aspect` koristi istu konvenciju. Horizont je 36 vrijednosti od sjevera u smjeru kazaljke, a isto tako ga prima PVGIS `userhorizon` (SPEC §5.1). Koordinate u PVGIS upitima i ključevima keša su `sprintf('%.6f')`. Vrijeme je UTC.
- PVGIS se zove samo sa servera, sa keširanjem i najviše 2 ponovna pokušaja (dizajn spec §10, NFR-7). Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()`). Jedini mrežni koraci su jednokratna snimanja fixture-a u Task 2 i Task 10, van Pest-a.
- Zaokruživanje: `area_m2` na 2 decimale (eMapa vrijednost ide kakva jeste), `usable_area_m2` i `max_kwp` na 1 decimalu (`max_kwp` se računa iz nezaokružene iskoristive površine), `specific_yield` na 1 decimalu, `kwh_year` i svaki `kwh_month` na cijeli kWh (kao `real-data.json`: 4.994). U testovima su brojevi iz JSON-a `float` (`4994.0`).
- Kolone `assessments.{lat, lng}` su `double`, a `assessments.{tilt_deg, aspect_deg, kwp, kwh_year, specific_yield}` i `roofs.{tilt_deg, aspect_deg}` su `real` (float4). Model Faze A nema float cast. Ko ih čita iz baze (presenteri, `voltis:validate`) radi `round((float) $v, n)` sa brojem decimala iz pravila iznad (lat/lng 6, uglovi 1, `kwp` 1). Tako u JSON-u nema stringa ni ostatka float4 (`1280.4000244`).
- Pinovi Faze A za tabelu `assessments`: `inputs` je tačno tijelo `AssessRequest` (isti ključevi kao `resources/js/fixtures/assess.request.json`, ništa više); `horizon` je tačno `{terrain: 36, buildings: 36|null, combined: 36}`; `kwp > 0`. Oblici `roof_geometry`, `rules_fired` i `economics` su oni iz sekcije „Ugovor" gore; ključevi izvora horizonta (`HorizonResult::$sourceKeys`) zato idu u `roof_geometry.horizon_source_keys`. Procjena se uvijek upisuje, a `id` je uvijek uuid; kad nema preporučene snage, zahtjev dobija 422 (T5). `auth-roofs` pravi krov iz `inputs`, `horizon.combined`, `kwp`, `tilt_deg` i `aspect_deg`.
- eMapa se iz ovog toka ne zove. Sve o eMapa zgradi dolazi iz keširanog reda `buildings_emapa` po `emapa_building_id`: `area_m2`, `height_m` (= `h`), parcela i obris kad zahtjev nema `polygon`. `roof_code` se ne koristi u računu, jer `roof_type` stiže u zahtjevu (UI ga predlaže iz `roof_code`). Susjedi za horizont od zgrada su samo iz baze (FR-17, roof-geometry).
- `src: user` dobija samo vrijednost koju je korisnik poslao (`tilt_deg`, `aspect_deg`, `overrides.*`, nacrtan obris bez eMapa zgrade). Vrijednost koju je Voltis izveo nosi izvor iz kojeg je izvedena.
- Pravila (`RuleInput::$maxRoofKwp`) dobijaju nezaokruženu najveću snagu krova ili `null`, nikad 0: rules za `maxRoofKwp <= 0` baca `InvalidArgumentException`. Zaokružena vrijednost ide samo u prikaz (`roof.max_kwp`).
- Van Crne Gore (`in_montenegro === false`) `economics` je `null` u koloni i u odgovoru. `SavingsCalculator` i `Co2Calculator` se tada ne zovu.
- CO₂ je jedna vrijednost: `Co2Result::$ifi` sa faktorom `emission_factor_ifi` (odluka tima). `gridLow` i `gridHigh` se ne prikazuju.
- Svaki broj u odgovoru je `Sourced` (`App\Support\Sourced::of`). Odgovor nosi `sources` iz `App\Support\Sources::collect(...)` nad svim korišćenim ključevima. `sources.pvgis.date` je datum `fetched_at` te procjene.
- Privatnost (SPEC §13, §14): server ne prima i ne vraća ime, JMB, adresu stanovanja ni telefon. Paket sadrži samo tehnička polja.
- Tekstovi za korisnike su na crnogorskom (ijekavica) i moraju biti tačno ovakvi:
  - **T1:** `Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh.` (dizajn spec §6.3)
  - **T2:** `Potrošnja mora biti veća od 0 kWh godišnje.`
  - **T3:** `Obris krova nije ispravan. Nacrtaj krov ponovo.`
  - **T4:** `PVGIS ne odgovara, a za ovaj krov još nema sačuvanog rezultata. Pokušaj ponovo za nekoliko minuta.`
  - **T5:** `Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.` (upozorenje R3 iz toka rules, doslovno)
  Kod, izuzeci, log ključevi i izlaz komande su na engleskom.
- PHP: vitičaste zagrade uvijek, promovisani konstruktori, eksplicitni povratni tipovi, PHPDoc oblici nizova. Model se upisuje sa `forceFill(...)->save()`, nezavisno od `$fillable` Faze A. `vendor/bin/pint --dirty --format agent` ide prije svakog commita.

## Review Focus

1. **PVGIS ne odgovara** (timeout, 5xx). Za isti unos koji već ima sačuvanu procjenu vraća se 200 sa `stale: true`, istim `id` i starim `fetched_at`. Bez sačuvane procjene vraća se 503 sa T4, bez reda u bazi i bez ijednog izmišljenog broja. → Task 5, Task 6.
2. **Potrošnja koja se ne može pretvoriti** (mjesečni račun dok tarife nemaju vrijednost) ili je 0 (dvanaest nula, mali račun). Očekuje se 422 na `consumption.value` sa T1 ili T2, prije bilo kog poziva PVGIS-a. → Task 5, Task 6.
3. **Neispravan nacrtan obris** (dvije tačke, kolinearne tačke, lat > 90, previše tačaka). Očekuje se 422 na `polygon` sa T3, nikad 500 i nikad pogrešna površina. „Leptir" se popravlja (to radi roof-geometry). → Task 4, Task 6.
4. **Nema preporučene snage** (potrošnja 50 kWh/god → rules `kwp = null`). Očekuje se 422 na `consumption.value` sa T5, bez reda u bazi i bez nula u proizvodnji. Izabrana snaga iznad priključka ostaje, ali je `pack_eligible = false`. → Task 5, Task 6.
5. **Neispravan ili nepostojeći UUID** u `/api/assessments/{assessment}/pack` daje 404, nikad 500 (Postgres ne prima `not-a-uuid` kao `uuid`). → Task 7.
6. **eMapa zgrada sa obrisom u zahtjevu** (`emapa_building_id` + `polygon`, tačno `assess.request.json`): 200, a ne 422. Obris je iz zahtjeva, površina i visina iz `buildings_emapa`, a `inputs` u odgovoru je tačno tijelo zahtjeva. Nijedan `src` nije `user` kad korisnik nije dirao nagib ni stranu krova. → Task 3, Task 4, Task 6.
7. **Krov van Crne Gore**: `economics` je `null` (nikakva ušteda u `breakdown`), `regime` je `out_of_scope`, a snaga i proizvodnja ostaju. → Task 5, Task 6.

## Struktura fajlova

| Fajl | Odgovornost |
|---|---|
| `app/Services/Sources/Pvgis/HttpPvgisClient.php` | `PvgisClient`: PVcalc, printhorizon, optimalni uglovi, TMY; keš, ponovni pokušaji, `SourceUnavailable` |
| `app/Services/Assessment/AssessInputData.php` | `AssessInput` ↔ normalizovan niz (zahtjev, kolona `inputs`, ključ za „posljednji rezultat") |
| `app/Services/Assessment/RoofSubject.php`, `RoofSubjectResolver.php` | od `building_id` / `emapa_building_id` / `polygon` do obrisa, izvora, površine iz katastra, visine i ključa isključenja |
| `app/Services/Assessment/AssessedRoof.php`, `RoofAssessor.php` | geometrija, azimut, nagib, horizont, iskoristiva površina, maks. snaga — blok `roof` |
| `app/Services/Assessment/PvgisAssessmentService.php` | `AssessmentService`: potrošnja, PVGIS, pravila, varijante, isplativost, CO₂, upis; `refreshStale` |
| `app/Services/Assessment/OrientationVariants.php` | istočna i zapadna varijanta kad R6 važi (`recommendation.variants`) |
| `app/Services/Assessment/AssessmentUnavailable.php` | izuzetak: PVGIS pao, uz posljednji rezultat za isti unos ili `null` |
| `app/Services/Assessment/AssessmentPresenter.php`, `PackPresenter.php` | `Assessment` → JSON iz ugovora (`assess.json`, `pack.json`) |
| `app/Http/Requests/Assessment/AssessRequest.php` | validacija i `toAssessInput()` |
| `app/Http/Controllers/Api/Assessment/{AssessController,AssessmentPackController,ShowAssessmentController}.php` | tanki kontroleri; sva tri prazna pravi Faza A, tok popunjava tijela |
| `routes/api/assess.php` | `whereUuid('assessment')` na rutama `show` i `pack` (rute pravi Faza A) |
| `app/Console/Commands/Assessment/ValidateEngineCommand.php` | `voltis:validate`: pv-engine naspram PVGIS-a nad TMY |
| `tests/Feature/Assessment/Support/{PvgisFake,AssessFixtures}.php` | lažni PVGIS po URL-u, podaci krova 2090/144, upis zgrada, parcela i parametara |
| `tests/Feature/Assessment/Fixtures/{pvgis_optimal,pvgis_tmy_48h}.json` | snimljeni PVGIS odgovori (Task 2, Task 10) |

---

### Task 1: Provjera okruženja toka

**Files:** – (samo provjera, bez commita osim spajanja `main`)

- [ ] **Step 1: Grana, tag i zavisnosti**

```bash
git branch --show-current                                   # stream/pvgis-assess
git merge-base --is-ancestor faza-a HEAD && echo faza-a-ok
git merge --no-edit main                                    # donosi roof-geometry, rules, economics
grep -L "NotImplemented" app/Services/Roof/PostgisRoofGeometry.php app/Services/Roof/CombinedHorizonBuilder.php \
  app/Services/Rules/ForwardChainingExpertSystem.php app/Services/Economics/{NetMeteringSavingsCalculator,EmissionFactorCo2Calculator,TariffConsumptionConverter}.php
```

Expected: `stream/pvgis-assess`, `faza-a-ok`, spajanje bez konflikta, a `grep -L` ispisuje svih 6 fajlova (nijedan više ne baca `NotImplemented`). Ako neki fali: `hc send t151 "tok pvgis-assess: main nema <tok>"` i stani.

- [ ] **Step 2: Testovi prolaze**

Run: `php artisan migrate:fresh --seed && php artisan test --compact`
Expected: sve PASS ili SKIPPED (skip samo sa razlogom `tok: …`), uključujući `tests/Feature/{Roof,Rules,Economics}`.

- [ ] **Step 3: Ugovori su kao u planu**

```bash
cat app/Contracts/{PvgisClient,AssessmentService}.php app/Contracts/Data/{PvcalcRequest,PvcalcResult,OptimalAngles,WeatherHour,AssessInput,Consumption,HorizonResult,RoofAnalysis,RuleInput,Recommendation,EconomicsInput,Economics,Co2Result,ValidateRequest,ValidateResult}.php
grep -n "fromPvgisProfile" tests/Feature/Support/HorizonTest.php
grep -n "function showcasePolygon\|function terrain36" tests/Feature/Roof/Support/RoofFixtures.php
grep -n "tok: pvgis-assess" tests/Feature/Foundation/ContainerTest.php tests/Feature/Contract/*.php
grep -n "buildings_emapa\|assess.request.json\|Assessment::factory()->showcase()" tests/Feature/Contract/*.php
grep -n "assess\|pack\|show" routes/api/assess.php
grep -n "economics" database/migrations/*_create_assessments_table.php resources/js/types/contracts.ts
grep -n "function forAspect" app/Support/OrientationFactor.php
```

Expected:
- potpisi su kao u Fazi A Task 7: `HorizonResult` ima `array $sourceKeys = []` kao posljednje polje, a `AssessInput` je `AssessInput(?string $buildingId, ?int $emapaBuildingId, ?array $polygon, string $roofType, ?float $tiltDeg, ?float $aspectDeg, Consumption $consumption, float $connectionKw, int $phases, bool $hasDiscount, string $buildingType, array $overrides)` — `emapaBuildingId` je drugo polje, bez podrazumijevane vrijednosti;
- `HorizonTest` pokazuje da li `Horizon::fromPvgisProfile` prima cio dekodiran `pvgis_horizon.json` ili samo `outputs.horizon_profile`. Zapamti to za Task 2 Step 3;
- dva reda u `ContainerTest` (`PvgisClient`, `AssessmentService`);
- `skip('tok: pvgis-assess')` na ugovornim testovima za `assess`, `show` i `pack`, a njihova priprema (Faza A Task 9) postoji: red `buildings_emapa` 173393, tijelo `assess.request.json`, `Assessment::factory()->showcase()`;
- sve tri rute;
- kolona `assessments.economics` je `nullable` i TS `AssessResponse.economics` dozvoljava `null` (van CG je `null`);
- `App\Support\OrientationFactor::forAspect(float $aspectDeg): ?float` postoji (Faza A).

Ako se potpis razlikuje: `hc send t151 "tok pvgis-assess: ugovor se razlikuje: <šta>"` i stani.

- [ ] **Step 4: Stanje zahtjeva za izmjenu ugovora**

```bash
grep -n '"stale"\|"fetched_at"\|"inputs"\|"variants"' resources/js/fixtures/assess.json
cat resources/js/fixtures/assess.request.json resources/js/fixtures/pack.json
grep -n "refreshStale" app/Contracts/AssessmentService.php app/Jobs/RefreshAssessments.php
grep -n "api.assessments.show" routes/api/assess.php
cat app/Http/Controllers/Api/Assessment/ShowAssessmentController.php
grep -n "variants" resources/js/types/contracts.ts
```

Expected: svaka komanda ima pogodak; `assess.json` je primjer iz sekcije „Ugovor" gore; `assess.request.json` je zakucan zahtjev iz odluka gore; `pack.json` ima ključeve iz tačke 3 gore; `ShowAssessmentController` postoji (prazan, iz Faze A). Ako nešto fali: `hc send t151 "tok pvgis-assess: Faza A nema <šta>"` i čekaj odgovor.

---

### Task 2: `HttpPvgisClient` — PVcalc, horizont, optimalni uglovi

**Files:**
- Modify: `app/Services/Sources/Pvgis/HttpPvgisClient.php` (placeholder Faze A)
- Create: `tests/Feature/Assessment/Support/PvgisFake.php`, `tests/Feature/Assessment/Fixtures/pvgis_optimal.json`
- Test: `tests/Feature/Assessment/PvgisClientTest.php`

**Interfaces:**
- Consumes: `App\Contracts\PvgisClient`; DTO-ovi `PvcalcRequest(float $lat, float $lng, float $tiltDeg, float $aspectDeg, float $kwp, float $lossPct, ?array $horizon36)`, `PvcalcResult(float $kwhYear, array $kwhMonth, float $specificYield, CarbonImmutable $fetchedAt, string $sourceVersion)` i `OptimalAngles(float $tiltDeg, float $aspectDeg, float $specificYield)`; `App\Support\Horizon::{fromPvgisProfile, hash}`; `Parameters`; `App\Exceptions\SourceUnavailable(string $source, string $reason)`.
- Produces:
  - `HttpPvgisClient::__construct(Parameters $parameters)`. Konstante su `BASE_URL = 'https://re.jrc.ec.europa.eu/api/v5_3/'` i `CACHE_TTL_DAYS = 30`.
  - `pvcalc(PvcalcRequest $r): PvcalcResult` — `GET PVcalc` sa parametrima:
    - `lat`, `lon` (`%.6f`), `peakpower` = kwp, `loss` = lossPct, `angle` = tilt, `aspect`, `outputformat=json`;
    - kad je `horizon36 !== null`, još `usehorizon=1` i `userhorizon` = 36 vrijednosti sa po 1 decimalom (`number_format($v, 1, '.', '')`), odvojene zarezom.

    Rezultat:
    - `kwhYear` = `outputs.totals.fixed.E_y`;
    - `kwhMonth` = 12 × `outputs.monthly.fixed[i].E_m`;
    - `specificYield` = `round(E_y / kwp, 1)`;
    - `fetchedAt` = trenutak preuzimanja (UTC);
    - `sourceVersion` = `sprintf('PVGIS 5.3 %s %d–%d', radiation_db, year_min, year_max)` iz `inputs.meteo_data`.
  - `horizon(float $lat, float $lng): array` — `GET printhorizon?lat&lon&outputformat=json`, pa `Horizon::fromPvgisProfile(...)` (argument kao u Task 1 Step 3). Vraća 36 float-ova.
  - `optimalAngles(float $lat, float $lng): OptimalAngles` — `GET PVcalc?lat&lon&peakpower=1&loss=<system_loss × 100>&optimalangles=1&outputformat=json`. Vraća `tiltDeg` = `inputs.mounting_system.fixed.slope.value`, `aspectDeg` = `….azimuth.value` i `specificYield` = `round(E_y, 1)`.
  - Keš (`Cache::remember`, TTL 30 dana) čuva samo uspješne odgovore, i to kao niz (DTO se pravi iz niza):
    - `pvgis:pvcalc:<sha1(json [lat %.6f, lng %.6f, round(tilt,1), round(aspect,1), kwp, lossPct, horizon36 ? Horizon::hash(horizon36) : null])>`;
    - `pvgis:horizon:<lat %.6f>:<lng %.6f>`;
    - `pvgis:optimal:<lat %.6f>:<lng %.6f>:<lossPct>`.
  - Greške:
    - `Http::timeout(15)->connectTimeout(5)->retry(3, 500, when: ConnectionException ili odgovor 5xx/429, throw: false)`, dakle 2 ponovna pokušaja;
    - poslije toga, ili za bilo koji drugi ne-2xx odgovor, ili kad nedostaje polje koje se čita: `SourceUnavailable('pvgis', '<status>: <najviše 200 znakova tijela ili poruka>')`;
    - `ConnectionException` poslije posljednjeg pokušaja postaje `SourceUnavailable`.
  - `Tests\Feature\Assessment\Support\PvgisFake` (final, statičko):
    - `up(): void` registruje jedan `Http::fake(callback)` koji po putanji vraća odgovor: `printhorizon` → `tests/Fixtures/sources/pvgis_horizon.json`, `PVcalc` sa `optimalangles=1` → `Fixtures/pvgis_optimal.json`, ostali `PVcalc` → `tests/Fixtures/sources/pvgis_roof.json`, a `tmy` → `Fixtures/pvgis_tmy_48h.json` (Task 10). Za tuđe URL-ove vraća `null`, pa ih `preventStrayRequests` odbija;
    - `down(int $status = 503): void` — isti callback od tada za sve PVGIS URL-ove vraća `$status`. Statičko stanje vraća `up()`, jer drugi `Http::fake` ne bi zamijenio prvi. Ponovni `up()` u istom testu registruje još jedan callback, ali on čita isto statičko stanje, pa je to bezopasno;
    - `endpoint(Request $r): ?string` — `printhorizon` | `PVcalc` (bez `optimalangles`) | `optimal` | `tmy` po putanji i upitu, a `null` za tuđi URL;
    - `calls(string $endpoint): int` — broj zahtjeva iz `Http::recorded()` za koje `endpoint` vraća taj naziv;
    - `query(Request $r): array<string, string>` — `parse_str` nad query dijelom URL-a;
    - `json(string $relativePath): array`.

- [ ] **Step 1: Snimi odgovor za optimalne uglove** (jednom, sa mreže, van testova)

```bash
curl -sf 'https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=42.432260&lon=19.277240&peakpower=1&loss=14&optimalangles=1&outputformat=json' \
  -o tests/Feature/Assessment/Fixtures/pvgis_optimal.json
php -r '$d = json_decode(file_get_contents("tests/Feature/Assessment/Fixtures/pvgis_optimal.json"), true); echo $d["inputs"]["mounting_system"]["fixed"]["slope"]["value"], " ", var_export($d["inputs"]["mounting_system"]["fixed"]["slope"]["optimal"], true), PHP_EOL;'
```

Expected: nagib između 30 i 40 i `true`. Ako PVGIS ne odgovori, pokušaj kasnije. Ako ni tada ne uspije: `hc send t151` i stani.

- [ ] **Step 2: Napiši test koji pada** — `PvgisClientTest` (`beforeEach`: `$this->seed(ParametersSeeder::class)`, `$this->travelTo('2026-12-04 10:45:00')`, `Sleep::fake()`; `$terrain` = `horizon.terrain_36_from_north_cw` iz `real-data.json`; `$request = new PvcalcRequest(42.43226, 19.27724, 30.0, 54.0, 1.0, 14.0, $terrain)`):
  - `it('reads yearly and monthly production from PVcalc')` — `PvgisFake::up()`:
    - `kwhYear === 1280.4`, `kwhMonth` ima 12 vrijednosti, `kwhMonth[0] === 63.12`, `kwhMonth[11] === 56.2`, `specificYield === 1280.4`;
    - `sourceVersion === 'PVGIS 5.3 PVGIS-SARAH3 2005–2023'`, `fetchedAt->toIso8601String()` je `2026-12-04T10:45:00+00:00`;
    - poslat upit ima `lat '42.432260'`, `lon '19.277240'`, `peakpower '1'`, `loss '14'`, `angle '30'`, `aspect '54'`, `usehorizon '1'`, `outputformat 'json'`;
    - `userhorizon` je `implode(',', array_map(fn ($v) => number_format($v, 1, '.', ''), $terrain))` i počinje sa `'3.8,4.1,2.8'`.
  - `it('derives specific yield from the peak power')` — isti fixture, `kwp` 2.0 → `specificYield === 640.2`.
  - `it('lets PVGIS use its own terrain without a horizon')` — `horizon36 = null` → upit nema ključeve `userhorizon` ni `usehorizon`.
  - `it('turns the PVGIS horizon profile into 36 values from north')` — `horizon(42.43226, 19.27724)` je `toBe($terrain)` (prvi 3,8, deveti 5,3).
  - `it('reads the optimal angles')` — rezultat je jednak vrijednostima iz `pvgis_optimal.json` (`slope.value`, `azimuth.value`, `round(E_y, 1)`); upit ima `optimalangles '1'`, `peakpower '1'`, `loss '14'`.
  - `it('caches answers per roof and horizon')`:
    - isti `pvcalc` dvaput → `PvgisFake::calls('PVcalc') === 1`;
    - aspect 55 → 2;
    - horizont sa promijenjenom jednom vrijednošću → 3;
    - `horizon()` dvaput → `calls('printhorizon') === 1`;
    - `travelTo('2027-01-04 10:46:00')`, pa isti `pvcalc` → 4.
  - `it('retries server errors twice')` — `Http::fakeSequence('re.jrc.ec.europa.eu/*')->push('', 503)->push('', 503)->push(PvgisFake::json('tests/Fixtures/sources/pvgis_roof.json'))->dontFailWhenEmpty()` → uspjeh i 3 zahtjeva (`dontFailWhenEmpty()` sprječava `OutOfBoundsException` ako stigne zahtjev više, pa test pada na broju zahtjeva).
  - `it('gives up after the second retry')` — `PvgisFake::up()`, pa `PvgisFake::down()` → `SourceUnavailable` i 3 zahtjeva. Poslije toga `PvgisFake::up()` i isti poziv → uspjeh i ukupno 4 zahtjeva, jer se greška ne kešira. Ovdje se ne koristi `fakeSequence`: Laravel zove sve registrovane stub callback-e i uzima prvi ne-`null` odgovor, pa bi iscrpljena sekvenca sa `dontFailWhenEmpty()` (prazan 200) zasjenila kasnije registrovan `PvgisFake`. Zato prebacivanje radi isti callback preko statičkog stanja.
  - `it('does not retry a rejected request')` — 400 `{"message": "Location over the sea. Please, select another location"}` → `SourceUnavailable` čija poruka sadrži `Location over the sea`, i tačno 1 zahtjev.
  - `it('treats a malformed answer as unavailable')` — 200 `{"outputs": {}}` → `SourceUnavailable`.
  - `it('treats a lost connection as unavailable')` — `Http::fake(['re.jrc.ec.europa.eu/*' => Http::failedConnection()])` → `SourceUnavailable`.

- [ ] **Step 3: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Assessment/PvgisClientTest.php`
Expected: FAIL sa `App\Exceptions\NotImplemented` (odnosno `PvgisFake` ne postoji).

- [ ] **Step 4: Implementiraj `PvgisFake` i tri metode klijenta** po Interfaces. `tmy()` i dalje baca `NotImplemented` do Task 10.

- [ ] **Step 5: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 6: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Sources/Pvgis/HttpPvgisClient.php tests/Feature/Assessment
git commit -m "feat(pvgis): PVcalc, horizon and optimal angles with cache and retries"
```

---

### Task 3: Unos procjene i predmet krova

**Files:**
- Create: `app/Services/Assessment/{AssessInputData,RoofSubject,RoofSubjectResolver}.php`
- Create: `tests/Feature/Assessment/Support/AssessFixtures.php`
- Test: `tests/Feature/Assessment/RoofSubjectResolverTest.php`

**Interfaces:**
- Consumes: `AssessInput`, `Consumption` (Faza A); `App\Support\{Geo, Parameters}`; tabele `buildings`, `buildings_emapa`.
- Produces:
  - `AssessInputData` (final, statičko):
    - `fromArray(array $data): AssessInput` — prima validiran zahtjev ili sačuvanu kolonu `inputs`. Brojevi postaju `float` (`phases` je `int`), a ključevi `overrides` kojih nema postaju `null`;
    - `toArray(AssessInput $in): array` — tijelo `AssessRequest` (pin Faze A za `assessments.inputs`), normalizovano, sa ključevima tačno ovim redom: `building_id`, `emapa_building_id`, `polygon`, `roof_type`, `tilt_deg`, `aspect_deg`, `consumption{kind, value, values}`, `connection_kw`, `phases`, `has_discount`, `building_type`, `overrides{kwp, price_per_kwp, usable_factor, panel_wp_per_m2}`.
  - `final readonly class RoofSubject(array $polygon, ?float $roofDirectionDeg, string $outlineSource, ?float $cadastralAreaM2, ?float $roofHeightM, ?string $roofHeightSrc, ?string $buildingId, ?int $emapaBuildingId, ?string $excludeBuildingKey)`. `outlineSource` je `emapa`|`overture`|`user`.
  - `RoofSubjectResolver::__construct(Parameters $parameters)`; `resolve(AssessInput $in): RoofSubject`:
    - **Obris:** `polygon` iz unosa (`user`) kad je dat, i uz `emapa_building_id`; inače eMapa red (`buildings_emapa`, GeoJSON preko `Geo::selectGeoJson`, `emapa`); inače Overture red (`buildings`, `overture`). Validacija zabranjuje `polygon` uz `building_id`. Za nepostojeći id baca `ModelNotFoundException`.
    - **`roofDirectionDeg`:** Overture `roof_direction`, kad je `building_id` dat (i uz eMapa obris).
    - **`cadastralAreaM2`:** eMapa `area_m2` kad je dat `emapa_building_id` (i uz obris iz unosa), inače `null`.
    - **Visina** (prva vrijednost > 0): eMapa `height_m` (`emapa`), pa Overture `height` (`overture`), pa `num_floors × floor_height` (`param:floor_height`), pa `assumed_building_height` (`param:assumed_building_height`), pa `null`.
    - **`excludeBuildingKey`:** `emapa:<id>`, inače `overture:<id>`, inače `null`.
  - `Tests\Feature\Assessment\Support\AssessFixtures` (final, statičko):
    - `realData(): array`;
    - `showcasePolygon(): array` (`roof.outline_lonlat` kao GeoJSON `Polygon`);
    - `terrain36(): array`;
    - `SHOWCASE_KWH_MONTH = [246.0, 273.0, 409.0, 468.0, 533.0, 569.0, 620.0, 578.0, 460.0, 374.0, 244.0, 219.0]`;
    - `request(array $changes = []): array` — zahtjev krova 2090/144: `polygon` = `showcasePolygon()`, `roof_type` `gable`, `tilt_deg` 30, `aspect_deg` 54, `consumption` `{kind: kwh_year, value: 5000, values: null}`, `connection_kw` 11, `phases` 3, `has_discount` false, `building_type` `house`, četiri `overrides` = `null`, `building_id` `null`, `emapa_building_id` `null`. Izmjene se primjenjuju po ključu vrha: `consumption` i `overrides` se spajaju jedan nivo (`array_replace`, kad je izmjena niz), a svaki drugi ključ, uključujući `polygon`, zamjenjuje se cijeli. Zato `['consumption' => ['value' => 50]]` mijenja samo vrijednost, a `['polygon' => null]` briše obris. Testovi ispod pišu `consumption.value: 50` kao skraćenicu za taj oblik;
    - `square(float $lat, float $lng, float $sizeM): array` — GeoJSON `Polygon`, kvadrat sa stranicama sjever–jug i istok–zapad, centar u tački, zatvoren prsten. Pretvaranje: 1° lat = 111.320 m, a 1° lng = 111.320 · cos φ m;
    - `contractRequest(): array` — dekodiran `resource_path('js/fixtures/assess.request.json')` (zakucan zahtjev Faze A: eMapa 173393 + obris, `tilt_deg` i `aspect_deg` `null`);
    - `input(array $changes = []): AssessInput` = `AssessInputData::fromArray(self::request($changes))`;
    - `insertShowcaseEmapa(): void` — `buildings_emapa` id `173393`, `parcel_no` `2090/144`, K.O. `Podgorica III`, opština `Podgorica`, `area_m2` 159.93, `height_m` 12.0, `roof_code` `g`, `geom` = `Geo::multi(Geo::fromGeoJson(showcasePolygon()))`;
    - `insertOverture(string $id, array $polygon, ?float $height, ?int $numFloors, ?float $roofDirection): void`;
    - `insertShowcaseParcel(): void` — `parcels` id `5001`, isti broj, K.O. i opština, `geom` = obris showcase krova;
    - `setParameter(string $key, ?float $value, bool $needsSource = false): void` — `updateOrInsert` za `valid_from 2026-01-01`, zatim `Cache::forget('voltis.parameters')` i `app()->forgetInstance(Parameters::class)`.

- [ ] **Step 1: Napiši test koji pada** — `RoofSubjectResolverTest` (`beforeEach`: seed `ParametersSeeder`):
  - `it('takes outline, cadastral area and height from eMapa')` — `insertShowcaseEmapa()`, `input(['polygon' => null, 'emapa_building_id' => 173393])`:
    - `outlineSource === 'emapa'`, `cadastralAreaM2 === 159.93`;
    - `roofHeightM === 12.0`, `roofHeightSrc === 'emapa'`;
    - `excludeBuildingKey === 'emapa:173393'`, `polygon['type'] === 'MultiPolygon'`, `roofDirectionDeg === null`.
  - `it('takes the outline, ridge and height from Overture')` — `insertOverture('ovt-1', showcasePolygon(), 9.0, 3, 280.0)`, `input(['polygon' => null, 'building_id' => 'ovt-1'])`:
    - `outlineSource === 'overture'`, `cadastralAreaM2 === null`, `roofDirectionDeg === 280.0`;
    - `roofHeightM === 9.0`, `roofHeightSrc === 'overture'`, `excludeBuildingKey === 'overture:ovt-1'`.
  - `it('derives the height from floors')` — `insertOverture('ovt-2', …, null, 4, null)` → `12.0` i `'param:floor_height'`.
  - `it('prefers the eMapa outline and height when both ids are given')` — oba reda (`ovt-1` sa 280°) → `outlineSource 'emapa'`, `roofDirectionDeg 280.0`, `roofHeightM 12.0`, `excludeBuildingKey 'emapa:173393'`.
  - `it('keeps the sent outline of an eMapa building')` — `insertShowcaseEmapa()`, `AssessInputData::fromArray(AssessFixtures::contractRequest())`:
    - `outlineSource === 'user'`, `polygon` je `toEqual(contractRequest()['polygon'])` (tip `Polygon`, ne `MultiPolygon` iz baze);
    - `cadastralAreaM2 === 159.93`, `roofHeightM === 12.0`, `roofHeightSrc === 'emapa'`, `excludeBuildingKey === 'emapa:173393'`.
  - Isto sa obrisom `AssessFixtures::square(42.43226, 19.27724, 8)` uz `emapa_building_id: 173393` → `polygon` je taj kvadrat, a površina i visina su i dalje iz eMape.
  - `it('gives a drawn roof the assumed height while the table has one')` — `input()` → `outlineSource 'user'`, `roofHeightM 6.0`, `roofHeightSrc 'param:assumed_building_height'` (seed P1: 6,0 m, `needs_source` true), `excludeBuildingKey null`. Poslije `setParameter('assumed_building_height', null, true)` i novog `app(RoofSubjectResolver::class)` → `roofHeightM null` i `roofHeightSrc null` (bez izmišljene visine).
  - `it('stores exactly the AssessRequest body')` — `$body = AssessFixtures::contractRequest()` → `array_keys(AssessInputData::toArray(AssessInputData::fromArray($body)))` je `toEqualCanonicalizing(array_keys($body))`, isto za `consumption` i `overrides`, a `toArray(fromArray($body))` je `toEqual($body)`.
  - `it('normalizes input for storage and comparison')`:
    - `AssessInputData::toArray(AssessFixtures::input(['overrides' => null]))['overrides']` je `['kwp' => null, 'price_per_kwp' => null, 'usable_factor' => null, 'panel_wp_per_m2' => null]`;
    - `connection_kw === 11.0`, `phases === 3`;
    - `toArray(fromArray(toArray($in))) === toArray($in)`;
    - `kwh_monthly` sa 12 vrijednosti → `consumption.values` su float-ovi, a `value` je `null`.

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Assessment/RoofSubjectResolverTest.php`
Expected: FAIL, `Class "App\Services\Assessment\RoofSubjectResolver" not found`.

- [ ] **Step 3: Implementiraj `AssessInputData`, `RoofSubject`, `RoofSubjectResolver` i `AssessFixtures`** (`php artisan make:class Services/Assessment/<Ime> --no-interaction`).

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Assessment tests/Feature/Assessment
git commit -m "feat(assess): normalized input and roof subject from eMapa, Overture or a drawn outline"
```

---

### Task 4: `RoofAssessor` — blok `roof` i horizont

**Files:**
- Create: `app/Services/Assessment/{AssessedRoof,RoofAssessor}.php`
- Test: `tests/Feature/Assessment/RoofAssessorTest.php`

**Interfaces:**
- Consumes: `RoofSubjectResolver`, `AssessFixtures` (Task 3); `PvgisClient::optimalAngles` (Task 2); `App\Contracts\RoofGeometry::analyze(array $polygon, string $roofType, ?float $roofDirectionDeg): RoofAnalysis` (baca `InvalidArgumentException` za neispravan obris); `App\Contracts\HorizonBuilder::build(float $lat, float $lng, float $roofHeightM, ?string $excludeBuildingKey): HorizonResult`; `Sourced::of`; `Parameters`.
- Produces:
  - `final readonly class AssessedRoof(RoofSubject $subject, RoofAnalysis $analysis, array $areaM2, array $usableAreaM2, array $maxKwp, ?float $roofMaxKwp, array $aspectDeg, array $tiltDeg, ?array $roofHeightM, HorizonResult $horizon)` — svako polje-niz je `Sourced` (`array{value: mixed, unit?: string, src: string}`). `roofMaxKwp` je nezaokružena najveća snaga za pravila (`area × uf × wp / 1000`), a `null` kad je `uf` ili `wp` `null` ili kad rezultat nije `> 0`. Metoda `roofBlock(): array` vraća ključeve `area_m2`, `usable_area_m2`, `max_kwp`, `aspect_deg`, `tilt_deg`, `centroid` (`[lat, lng]`), `in_montenegro`, `roof_height_m` i `aspect_method` (`RoofAnalysis::$aspectSource`) — oblik `roof_geometry` iz sekcije „Ugovor" bez `horizon_source_keys`.
  - `RoofAssessor::__construct(RoofSubjectResolver $subjects, RoofGeometry $geometry, HorizonBuilder $horizons, PvgisClient $pvgis, Parameters $parameters)`; `assess(AssessInput $in): AssessedRoof`. Pravila:

| Polje | Vrijednost | `src` | `unit` |
|---|---|---|---|
| `area_m2` | `cadastralAreaM2` ?? `round(analysis.areaM2, 2)` | `emapa` kad postoji `cadastralAreaM2`, inače `outlineSource` (`overture`\|`user`) | `m²` |
| `usable_area_m2` | `round(area × uf, 1)`; `null` kad je `uf` `null` | `user` ako je `overrides.usable_factor`, inače `param:usable_factor` | `m²` |
| `max_kwp` | `round(roofMaxKwp, 1)`; `null` kad je `roofMaxKwp` `null` | `user` ako je `overrides.panel_wp_per_m2`, inače `param:panel_wp_per_m2` | `kWp` |
| `aspect_deg` | `in.aspectDeg` ?? `analysis.aspectDeg` | `user` samo kad je `in.aspectDeg !== null`; inače po `analysis.aspectSource`: `roof_direction` → `overture`, `oriented_envelope` i `flat_default` → `voltis`, `emapa` → `emapa`, `user` → `user` | – |
| `tilt_deg` | `in.tiltDeg` ?? (`flat` → `optimalAngles(centroid).tiltDeg`) ?? `default_tilt_sloped` | `user` samo kad je `in.tiltDeg !== null`; inače `pvgis` \| `param:default_tilt_sloped` | – |
| `roof_height_m` | `subject.roofHeightM` ili `null` (cijeli `Sourced` je tada `null`) | `subject.roofHeightSrc` | `m` |

  `horizon` = `build(centroidLat, centroidLng, subject.roofHeightM ?? 0.0, subject.excludeBuildingKey)`. `InvalidArgumentException` iz `analyze` postaje `ValidationException::withMessages(['polygon' => [T3]])`, a `SourceUnavailable` prolazi dalje.

- [ ] **Step 1: Napiši test koji pada** — `RoofAssessorTest` (`beforeEach`: seed `ParametersSeeder` i `MontenegroBorderSeeder`, `PvgisFake::up()`):
  - `it('assesses the drawn showcase roof')` — `assess(AssessFixtures::input())`:
    - `areaM2` je `value` 159,95 ± 0,02 (katastar 159,93), `unit 'm²'`, `src 'user'`;
    - `usableAreaM2 === ['value' => 112.0, 'unit' => 'm²', 'src' => 'param:usable_factor']`, `maxKwp === ['value' => 25.2, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2']` (seed P1: 159,95 · 0,70 = 111,97; · 0,225 = 25,19);
    - `aspectDeg === ['value' => 54.0, 'src' => 'user']`, `tiltDeg === ['value' => 30.0, 'src' => 'user']`;
    - `roofBlock()['centroid']` je 42,432266 / 19,27725 ± 0,000002, `in_montenegro === true`;
    - `horizon->terrain36 === AssessFixtures::terrain36()`, `buildings36 === null`, `combined36 === terrain36`;
    - `PvgisFake::calls('optimal') === 0`.
  - `it('takes the aspect from the outline when the user gives none')` — `aspect_deg: null` → `['value' => 55.0, 'src' => 'voltis']`, `roofBlock()['aspect_method'] === 'oriented_envelope'`.
  - `it('takes the aspect from the Overture ridge')` — `insertOverture('ovt-1', showcasePolygon(), 9.0, null, 280.0)`, `polygon: null, building_id: 'ovt-1', aspect_deg: null` → `['value' => 10.0, 'src' => 'overture']`, `areaM2['src'] === 'overture'`.
  - `it('uses the cadastral area and the user\'s panel figures')` — `insertShowcaseEmapa()`, `polygon: null, emapa_building_id: 173393, overrides: {usable_factor: 0.6, panel_wp_per_m2: 200}`:
    - `areaM2 === ['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa']`;
    - `usableAreaM2 === ['value' => 96.0, 'unit' => 'm²', 'src' => 'user']`;
    - `maxKwp === ['value' => 19.2, 'unit' => 'kWp', 'src' => 'user']`.
  - `it('follows panel parameters from the table')` — `setParameter('usable_factor', 0.6)`, `setParameter('panel_wp_per_m2', 170.0)`, novi `app(RoofAssessor::class)`, nacrtan obris → `usableAreaM2 === ['value' => 96.0, 'unit' => 'm²', 'src' => 'param:usable_factor']`, a `maxKwp === ['value' => 16.3, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2']` (159,95 · 0,6 · 0,17 = 16,31). `roofMaxKwp` je 16,31 ± 0,02 (nezaokružen).
  - `it('hands the rules an unrounded roof maximum')` — iste dvije vrijednosti, obris `AssessFixtures::square(42.43226, 19.27724, 0.6)` (0,36 m²) → `maxKwp['value'] === 0.0` (prikaz), a `roofMaxKwp` je 0,0367 ± 0,001 i `> 0`. Poslije `setParameter('panel_wp_per_m2', null, true)` i novog `app(RoofAssessor::class)` → `roofMaxKwp === null` i `maxKwp['value'] === null`.
  - `it('takes area and height from eMapa for a sent outline')` — `insertShowcaseEmapa()`, `AssessInputData::fromArray(AssessFixtures::contractRequest())`:
    - `areaM2 === ['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa']`;
    - `aspectDeg === ['value' => 55.0, 'src' => 'voltis']`, `tiltDeg === ['value' => 30.0, 'src' => 'param:default_tilt_sloped']` (korisnik nije poslao ni jedno);
    - `roofHeightM === ['value' => 12.0, 'unit' => 'm', 'src' => 'emapa']`, `roofBlock()['aspect_method'] === 'oriented_envelope'`;
    - nijedan `src` u `roofBlock()` nije `user`.
  - `it('asks PVGIS for the tilt of a flat roof')` — `roof_type: 'flat', tilt_deg: null, aspect_deg: null`:
    - `tiltDeg === ['value' => <slope.value iz pvgis_optimal.json kao float>, 'src' => 'pvgis']`;
    - `aspectDeg === ['value' => 0.0, 'src' => 'voltis']`;
    - `PvgisFake::calls('optimal') === 1`.
  - `it('uses the default tilt for a sloped roof')` — `tilt_deg: null` → `['value' => 30.0, 'src' => 'param:default_tilt_sloped']` i `calls('optimal') === 0`.
  - `it('passes roof height and exclusion key to the horizon')` — `$this->mock(HorizonBuilder::class)` hvata argumente `build`. Za eMapa unos: visina `12.0` i ključ `'emapa:173393'`. Za nacrtan obris: `6.0` (`assumed_building_height` iz seed-a) i `null`; poslije `setParameter('assumed_building_height', null, true)` i novog `app(RoofAssessor::class)`: `0.0` i `null`. Vraća `new HorizonResult(terrain36(), null, terrain36(), Horizon::hash(terrain36()), ['pvgis'])`.
  - `it('rejects an outline it cannot repair')` — `polygon` sa dvije tačke (`[[19.26, 42.44], [19.2601, 42.44], [19.26, 42.44]]`) → `ValidationException`, `errors()['polygon'] === [T3]`, `PvgisFake::calls('printhorizon') === 0`.
  - `it('knows a roof outside Montenegro')` — `AssessFixtures::square(42.0683, 19.5126, 10)` (Skadar) → `roofBlock()['in_montenegro'] === false`, bez izuzetka.
  - `it('keeps the roof block keys stable')` — `array_keys(roofBlock()) === ['area_m2', 'usable_area_m2', 'max_kwp', 'aspect_deg', 'tilt_deg', 'centroid', 'in_montenegro', 'roof_height_m', 'aspect_method']`.

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Assessment/RoofAssessorTest.php`
Expected: FAIL, `Class "App\Services\Assessment\RoofAssessor" not found`.

- [ ] **Step 3: Implementiraj `AssessedRoof` i `RoofAssessor`** po tabeli.

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Assessment tests/Feature/Assessment/RoofAssessorTest.php
git commit -m "feat(assess): roof block with area, aspect, tilt, panel capacity and horizon"
```

---

### Task 5: `PvgisAssessmentService::assess`

**Files:**
- Modify: `app/Services/Assessment/PvgisAssessmentService.php` (placeholder Faze A)
- Create: `app/Services/Assessment/{AssessmentUnavailable,OrientationVariants}.php`
- Test: `tests/Feature/Assessment/AssessmentServiceTest.php`

**Interfaces:**
- Consumes: `RoofAssessor`, `AssessedRoof` (Task 4); `AssessInputData` (Task 3); `PvgisClient::pvcalc` (Task 2); `ConsumptionConverter::toAnnualKwh(Consumption $c, float $connectionKw): ?float`; `ExpertSystem::evaluate(RuleInput $in): Recommendation` sa `RuleInput(..., ?float $kwpOverride = null)`; `SavingsCalculator::calculate(EconomicsInput $in): Economics`; `Co2Calculator::calculate(float $kwhYear): Co2Result`; model `App\Models\Assessment`.
- Produces:
  - `final class AssessmentUnavailable extends RuntimeException` sa `__construct(public readonly ?Assessment $lastKnown, SourceUnavailable $previous)`. Poruka je poruka `$previous`.
  - `OrientationVariants::__construct(OrientationFactor $orientation)` (`App\Support\OrientationFactor`, Faza A: `forAspect(float $aspectDeg): ?float` = linearna interpolacija `orientation_yield_*_30` po aspectu ÷ `orientation_yield_optimum`, `null` kad vrijednost nedostaje); `for(Recommendation $rec, float $kwhYear, float $aspectDeg): array` (`list<array{side: 'istok'|'zapad', aspect_deg: float, kwh_year: array{value: float, unit: string, src: string}}>`):
    - `current = forAspect($aspectDeg)`;
    - prazna lista kad je `rec.kwp` `null`, kad pravilo R6 nema `fired === true`, kad je `current` `null` ili `<= 0`, ili kad je `forAspect(-90)` ili `forAspect(90)` `null`;
    - inače dva elementa, tim redom: `['side' => 'istok', 'aspect_deg' => -90.0, 'kwh_year' => Sourced::of(round($kwhYear × forAspect(-90) ÷ current), 'param:orientation_yield_east_30', 'kWh')]` i `['side' => 'zapad', 'aspect_deg' => 90.0, 'kwh_year' => Sourced::of(round($kwhYear × forAspect(90) ÷ current), 'param:orientation_yield_west_30', 'kWh')]`.
  - `PvgisAssessmentService::__construct(RoofAssessor $roofs, PvgisClient $pvgis, ConsumptionConverter $consumption, ExpertSystem $experts, SavingsCalculator $savings, Co2Calculator $co2, OrientationVariants $variants, Parameters $parameters)`; `assess(AssessInput $in): Assessment`. Koraci redom:
    1. `annual = toAnnualKwh(consumption, connectionKw)`. Kad je `null`, baca `ValidationException` na `consumption.value` sa T1. Kad je `<= 0`, isto sa T2. Oba slučaja se dešavaju prije bilo kog poziva izvora.
    2. `roof = roofs->assess(in)`.
    3. `pv = pvgis->pvcalc(new PvcalcRequest(centroidLat, centroidLng, tilt, aspect, 1.0, system_loss × 100, horizon.combined36))`. Kad `system_loss` nema vrijednost, baca `MissingParameter('system_loss')`.
    4. `rec = experts->evaluate(new RuleInput(annual, pv.specificYield, roof.roofMaxKwp, connectionKw, phases, aspect, buildingType, inMontenegro, hasDiscount, overrides.kwp))` — `roofMaxKwp` je nezaokružen ili `null`, nikad 0.
    5. Kad je `rec.kwp !== null`:
       - `kwhYear = round(rec.kwp × pv.kwhYear)` i `kwhMonth[i] = round(rec.kwp × pv.kwhMonth[i])`;
       - `variants = variants->for(rec, kwhYear, aspect)` (`aspect` = vrijednost iz `AssessedRoof::$aspectDeg`);
       - samo kad je `inMontenegro`: `econ = savings->calculate(new EconomicsInput(rec.kwp, kwhYear, kwhMonth, annual, hasDiscount, overrides.price_per_kwp, consumption.kind === 'kwh_monthly' ? consumption.values : null))` i `co2 = co2->calculate(kwhYear)`. Van Crne Gore se ne zovu, a `economics` je `null`.

       Kad je `rec.kwp` `null`, baca se `ValidationException::withMessages(['consumption.value' => [T5]])` i ništa se ne upisuje (`assessments.kwp > 0`, dizajn spec §6.3).
    6. Upis (`forceFill`, pa `save`):

| Kolona | Vrijednost |
|---|---|
| `roof_id` | `null` |
| `lat`, `lng` | centroid |
| `tilt_deg`, `aspect_deg` | vrijednosti iz `AssessedRoof` |
| `kwp` | `rec.kwp` |
| `kwh_year` | `kwhYear` |
| `kwh_month` | `kwhMonth` |
| `specific_yield` | `pv.specificYield` |
| `horizon_hash` | `horizon.hash` |
| `inputs` | `AssessInputData::toArray(in)` |
| `roof_geometry` | `roof->roofBlock()` + `horizon_source_keys` = `horizon.sourceKeys` |
| `horizon` | tačno `{terrain, buildings, combined}` |
| `in_montenegro` | iz analize krova |
| `rules_fired` | `{kwp, regime, pack_eligible, rules: [{id, fired, title, explanation, basis}], warnings, variants}` (sekcija „Ugovor") |
| `economics` | `{investment, savings_year, payback_years, co2_kg_year, breakdown, source_keys}` (sekcija „Ugovor"); `null` van Crne Gore |
| `source_version` | `pv.sourceVersion` |
| `fetched_at` | `pv.fetchedAt` |

       Blok `economics` ima ove vrijednosti:
       - `investment` = `Sourced::of(econ.investment, econ.sourceKeys[0], 'EUR')`;
       - `savings_year` = `Sourced::of(econ.savingsYear, 'voltis', 'EUR')`;
       - `payback_years` = `Sourced::of(econ.paybackYears, 'voltis', 'years')`;
       - `co2_kg_year` = `Sourced::of(co2.ifi, 'param:emission_factor_ifi', 'kg')` (odluka tima, dizajn spec §13);
       - `breakdown` = `econ.breakdown` 1:1;
       - `source_keys` = `econ.sourceKeys`.

       Za krov van Crne Gore (`in_montenegro === false`) kolona `economics` je `NULL`, uključujući `breakdown`: Voltis računa po crnogorskim propisima i cijenama (R4: „crnogorska pravila za kupce-proizvođače ne važe"), pa tu nema investicije, uštede ni CO₂.
    7. `SourceUnavailable` iz koraka 2 ili 3 hvata se i baca se `AssessmentUnavailable`. Njen `lastKnown` je posljednja procjena (`created_at desc`) sa istim unosom: `whereRaw('inputs = ?::jsonb', [json_encode(AssessInputData::toArray(in))])`, ili `null`.

- [ ] **Step 1: Napiši test koji pada** — `AssessmentServiceTest` (`beforeEach`: seed `ParametersSeeder` i `MontenegroBorderSeeder`, `travelTo('2026-12-04 10:45:00')`, `Sleep::fake()`, `PvgisFake::up()`):

```php
it('assesses the showcase roof like real-data.json', function () {
    $input = AssessFixtures::input();
    $assessment = app(AssessmentService::class)->assess($input);

    expect($assessment->exists)->toBeTrue()
        ->and($assessment->kwp)->toBe(3.9)
        ->and($assessment->kwh_year)->toBe(4994.0)
        ->and($assessment->kwh_month)->toBe(AssessFixtures::SHOWCASE_KWH_MONTH)
        ->and($assessment->specific_yield)->toBe(1280.4)
        ->and($assessment->horizon_hash)->toBe(Horizon::hash(AssessFixtures::terrain36()))
        ->and($assessment->source_version)->toBe('PVGIS 5.3 PVGIS-SARAH3 2005–2023')
        ->and($assessment->inputs)->toEqual(AssessInputData::toArray($input))
        ->and($assessment->horizon)->toBe(['terrain' => AssessFixtures::terrain36(), 'buildings' => null, 'combined' => AssessFixtures::terrain36()])
        ->and($assessment->roof_geometry['horizon_source_keys'])->toBe(['pvgis'])
        ->and($assessment->rules_fired['regime'])->toBe('net_metering')
        ->and($assessment->rules_fired['pack_eligible'])->toBeTrue()
        ->and($assessment->rules_fired['rules'])->toHaveCount(12)
        ->and($assessment->rules_fired['rules'][0])->toBe([
            'id' => 'R1', 'fired' => true, 'title' => 'Snaga prati godišnju potrošnju',
            'explanation' => '5.000 kWh ÷ 1.280 kWh po kWp ≈ 3,9 kWp.', 'basis' => 'naše zaključivanje iz čl. 68',
        ])
        ->and($assessment->economics['investment'])->toBe(['value' => 5070.0, 'unit' => 'EUR', 'src' => 'param:price_per_kwp'])
        ->and($assessment->economics['savings_year'])->toBe(['value' => 508.23, 'unit' => 'EUR', 'src' => 'voltis'])
        ->and($assessment->economics['payback_years'])->toBe(['value' => 10.0, 'unit' => 'years', 'src' => 'voltis'])
        ->and($assessment->economics['co2_kg_year'])->toBe(['value' => 3691.0, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'])
        ->and($assessment->economics['breakdown']['status'])->toBe('complete')
        ->and($assessment->roof_geometry['max_kwp'])->toBe(['value' => 25.2, 'unit' => 'kWp', 'src' => 'param:panel_wp_per_m2'])
        ->and($assessment->rules_fired['variants'])->toBe([])
        ->and(array_keys($assessment->roof_geometry))->toBe(['area_m2', 'usable_area_m2', 'max_kwp', 'aspect_deg', 'tilt_deg', 'centroid', 'in_montenegro', 'roof_height_m', 'aspect_method', 'horizon_source_keys'])
        ->and(array_keys($assessment->rules_fired))->toBe(['kwp', 'regime', 'pack_eligible', 'rules', 'warnings', 'variants'])
        ->and(array_keys($assessment->economics))->toBe(['investment', 'savings_year', 'payback_years', 'co2_kg_year', 'breakdown', 'source_keys']);

    $query = PvgisFake::query(Http::recorded(fn ($r) => PvgisFake::endpoint($r) === 'PVcalc')->first()[0]);
    expect($query)->toMatchArray(['peakpower' => '1', 'loss' => '14', 'angle' => '30', 'aspect' => '54'])
        ->and($query['userhorizon'])->toStartWith('3.8,4.1,2.8');
});
```

  `PvgisFake::endpoint(Request $r): ?string` je javna pomoćna metoda iz Task 2. Ostali testovi:
  - `it('keeps the power the user chose')` — `overrides.kwp: 5`:
    - `kwp === 5.0`, `kwh_year === 6402.0`;
    - `economics.investment.value === 6500.0` (5 × 1.300);
    - `explanation` pravila R2 i R3 je `'Ne važi: snagu si izabrao sam (5 kWp).'`.
  - `it('keeps a chosen power above the connection but withholds the pack')` — `overrides.kwp: 12` → `kwp === 12.0`, `pack_eligible === false`, `warnings` sadrži `'Snaga (12 kW) prelazi priključnu snagu (11 kW): paket dokumenata se ne pravi.'`.
  - `it('refuses consumption too small for a system')` — `consumption.value: 50` → `ValidationException`, `errors()['consumption.value'] === [T5]`, `Assessment::count() === 0`.
  - `it('refuses a bill it cannot convert yet')` — `setParameter('energy_price_vt', null, true)` (seed P1 ima sve tarife, pa test sam briše jednu), novi servis, pa `consumption: {kind: bill_monthly_eur, value: 50, values: null}` → `ValidationException`, `errors()['consumption.value'] === [T1]`, `Http::recorded()` je prazan.
  - `it('refuses zero consumption')` — `kwh_monthly` sa 12 nula → `[T2]` i nijedan PVGIS poziv.
  - `it('reuses PVGIS answers for the same roof')` — dvaput isti unos → dva reda u `assessments`, `PvgisFake::calls('PVcalc') === 1`, `calls('printhorizon') === 1`.
  - `it('hands back the last result when PVGIS is down')`:
    - prva procjena uspije;
    - `Cache::flush()`, `PvgisFake::down()`, pa isti unos → `AssessmentUnavailable` sa `lastKnown->id` jednakim prvom id-u;
    - unos sa `connection_kw: 12` → `lastKnown === null`;
    - u bazi ostaje jedan red.
  - `it('values savings with the seeded tariffs, but not outside Montenegro')` — seed P1 bez izmjena (brojevi iz `economics_reference.py`, `cases.showcase_seed`; isti kao plan `economics` Task 4):
    - krov 2090/144 → `economics.savings_year.value === 508.23`, `economics.payback_years.value === 10.0`, `economics.breakdown.items.network_losses_fee === 57.34` (VT + NT);
    - `polygon: AssessFixtures::square(42.0683, 19.5126, 10)`, `roof_type: 'flat'` (Skadar, isti PVGIS fixture) → `in_montenegro === false`, `rules_fired.regime === 'out_of_scope'`, `kwp === 3.9`, `kwh_year === 4994.0`, a `economics` je `null` (ni `breakdown` ne postoji).
  - `it('hides savings while a tariff waits for a source')` — `setParameter('vat_rate', 0.21, true)` i novi servis → `economics.savings_year.value === null`, `economics.payback_years.value === null`, `economics.breakdown.status === 'awaiting_tariffs'`, `economics.breakdown.unconfirmed === ['vat_rate']`, a `economics.investment.value === 5070.0`.
  - `it('passes monthly consumption to the savings calculator')` — `consumption: {kind: kwh_monthly, value: null, values: [600 × 6, 200 × 6]}` i `$this->mock(SavingsCalculator::class, fn (MockInterface $m) => $m->shouldReceive('calculate')->andReturnUsing(function (EconomicsInput $in) use (&$captured) { $captured = $in; return app(NetMeteringSavingsCalculator::class)->calculate($in); }))` → `$captured->annualConsumptionKwh === 4800.0`, `$captured->consumptionKwhMonth === [600.0, 600.0, 600.0, 600.0, 600.0, 600.0, 200.0, 200.0, 200.0, 200.0, 200.0, 200.0]`; za unos `kwh_year` → `$captured->consumptionKwhMonth === null`.
  - `it('does not price a roof outside Montenegro')` — `$this->mock(SavingsCalculator::class)->shouldNotReceive('calculate')` i `$this->mock(Co2Calculator::class)->shouldNotReceive('calculate')`, Skadar kao gore → procjena je upisana, `economics === null`, `pack_eligible === false`.
  - `it('offers east and west variants for a roof facing north')` — `aspect_deg: 180` → R6 ima `fired === true`, a `rules_fired['variants']` je:
    `[['side' => 'istok', 'aspect_deg' => -90.0, 'kwh_year' => ['value' => 7312.0, 'unit' => 'kWh', 'src' => 'param:orientation_yield_east_30']], ['side' => 'zapad', 'aspect_deg' => 90.0, 'kwh_year' => ['value' => 7221.0, 'unit' => 'kWh', 'src' => 'param:orientation_yield_west_30']]]`
    (`kwh_year` 4.994 jer lažni PVGIS vraća isti odgovor za svaku stranu; `forAspect(180)` = 767/1411, `forAspect(-90)` = 1123/1411, `forAspect(90)` = 1109/1411: 4.994 × 1.123 ÷ 767 = 7.311,9; 4.994 × 1.109 ÷ 767 = 7.220,8). Poslije `setParameter('orientation_yield_north_30', null)` i novog servisa (`app(AssessmentService::class)`, jer `OrientationFactor` drži `Parameters`) → `variants === []`.

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Assessment/AssessmentServiceTest.php`
Expected: FAIL sa `App\Exceptions\NotImplemented`.

- [ ] **Step 3: Implementiraj `AssessmentUnavailable` i `PvgisAssessmentService::assess`** po koracima iz Interfaces.

- [ ] **Step 4: Pokreni — očekuje se PASS**; zatim `php artisan test --compact tests/Feature/Assessment` → sve PASS.

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Assessment tests/Feature/Assessment/AssessmentServiceTest.php
git commit -m "feat(assess): PVGIS production, rules, economics and CO2 in one stored assessment"
```

---

### Task 6: `POST /api/assess` — Form Request, presenter i kontroler

**Files:**
- Create: `app/Http/Requests/Assessment/AssessRequest.php` (`php artisan make:request Assessment/AssessRequest --no-interaction`), `app/Services/Assessment/AssessmentPresenter.php`
- Modify: `app/Http/Controllers/Api/Assessment/AssessController.php` (placeholder Faze A)
- Test: `tests/Feature/Assessment/AssessEndpointTest.php`

**Interfaces:**
- Consumes: `AssessmentService` (Task 5), `AssessmentUnavailable`, `AssessInputData`; `Sources::collect(array $srcKeys): array`; `expectMatchesContract(TestResponse $response, string $fixture): void` (Faza A, globalna funkcija u `tests/Pest.php`; pravila u odlukama gore); `resources/js/fixtures/{assess,assess.request}.json`.
- Produces:
  - `AssessRequest`: `authorize(): bool` (`true`), `rules(): array`, `attributes(): array`, `toAssessInput(): AssessInput` (`AssessInputData::fromArray($this->validated())`). Pravila:

| Ključ | Pravila |
|---|---|
| `building_id` | `nullable`, `string`, `exists:buildings,id` |
| `emapa_building_id` | `nullable`, `integer`, `exists:buildings_emapa,id` |
| `polygon` | `nullable`, `required_without_all:building_id,emapa_building_id`, `prohibits:building_id`, `array:type,coordinates` (uz `emapa_building_id` je dozvoljen) |
| `polygon.type` | `required_with:polygon`, `in:Polygon,MultiPolygon` |
| `polygon.coordinates` | `required_with:polygon`, `array`, `min:1`, `max:50` |
| `polygon.coordinates.*` | `array`, `max:1000` |
| `roof_type` | `required`, `in:flat,mono,gable` |
| `tilt_deg` | `nullable`, `numeric`, `between:0,90` |
| `aspect_deg` | `nullable`, `numeric`, `between:-180,180` |
| `consumption` | `required`, `array:kind,value,values` |
| `consumption.kind` | `required`, `in:kwh_year,bill_monthly_eur,kwh_monthly` |
| `consumption.value` | `nullable`, `required_if:consumption.kind,kwh_year,bill_monthly_eur`, `numeric`, `gt:0` |
| `consumption.values` | `nullable`, `required_if:consumption.kind,kwh_monthly`, `array`, `size:12` |
| `consumption.values.*` | `required`, `numeric`, `min:0` |
| `connection_kw` | `required`, `numeric`, `gt:0` |
| `phases` | `required`, `integer`, `in:1,3` |
| `has_discount` | `required`, `boolean` |
| `building_type` | `required`, `in:house,apartment_building,other` |
| `overrides` | `nullable`, `array:kwp,price_per_kwp,usable_factor,panel_wp_per_m2` |
| `overrides.kwp`, `overrides.price_per_kwp`, `overrides.panel_wp_per_m2` | `nullable`, `numeric`, `gt:0` |
| `overrides.usable_factor` | `nullable`, `numeric`, `gt:0`, `lte:1` |

    Za `attributes()` ključ ide u naziv: `building_id` → `zgrada`, `emapa_building_id` → `zgrada (eMapa)`, `polygon` → `obris krova`, `roof_type` → `tip krova`, `tilt_deg` → `nagib`, `aspect_deg` → `strana krova`, `consumption.kind` → `vrsta potrošnje`, `consumption.value` → `potrošnja`, `consumption.values` → `mjesečna potrošnja`, `connection_kw` → `priključna snaga`, `phases` → `broj faza`, `has_discount` → `popust`, `building_type` → `tip objekta`, `overrides.kwp` → `snaga sistema`, `overrides.price_per_kwp` → `cijena po kWp`, `overrides.usable_factor` → `iskoristivi dio krova`, `overrides.panel_wp_per_m2` → `snaga panela po m²`.
  - `AssessmentPresenter::__construct()` (bez zavisnosti) i `present(Assessment $a, bool $stale = false): array`. Rezultat ima ključeve, tim redom kao primjer `assess.json` iz sekcije „Ugovor":
    - `id`;
    - `inputs` — kolona `inputs` bez promjena (tačno tijelo `AssessRequest`);
    - `roof` — iz `roof_geometry`, samo ključevi ugovora: `area_m2`, `usable_area_m2`, `max_kwp`, `aspect_deg`, `tilt_deg`, `centroid`, `in_montenegro`;
    - `horizon` — `{terrain, buildings, combined}`;
    - `production`:
      - `kwp` = `Sourced::of(rules_fired.kwp, inputs.overrides.kwp !== null ? 'user' : 'rules')`;
      - `kwh_year` i `kwh_month` = `Sourced` sa `src 'pvgis'` i `unit 'kWh'`;
      - `specific_yield` = `Sourced` sa `unit 'kWh/kWp'` i `src 'pvgis'`;
    - `recommendation` — `rules_fired` bez promjena (uključujući `variants`);
    - `economics` — kolona bez `source_keys`, ili `null` kad je kolona `null` (van Crne Gore);
    - `sources` — `Sources::collect` nad sortiranim jedinstvenim skupom: svi `src` iz `roof_geometry` (uključujući `roof_height_m`), `production`, `recommendation.variants[].kwh_year` i `economics`, plus `roof_geometry.horizon_source_keys`, `economics.source_keys` (kad `economics` nije `null`), `rules`, i `param:orientation_yield_north_30` kad `variants` nije prazna (faktor trenutne strane za krov na koji R6 upozori leži između istoka ili zapada i sjevera). Datum u `sources.pvgis.date` je `fetched_at->toDateString()`;
    - `stale` i `fetched_at` (`toIso8601ZuluString()`).
  - `AssessController::__invoke(AssessRequest $request, AssessmentService $service, AssessmentPresenter $presenter): JsonResponse`:
    - uspjeh → 200 sa `present($a)`;
    - `AssessmentUnavailable` sa `lastKnown` → 200 sa `present($lastKnown, stale: true)`;
    - `AssessmentUnavailable` bez `lastKnown` → 503 `{"message": T4, "source": "pvgis"}`;
    - u oba slučaja pada ide `Log::warning('assessment_pvgis_unavailable', ['reason' => …, 'stale' => bool])`.

- [ ] **Step 1: Napiši test koji pada** — `AssessEndpointTest` (isti `beforeEach` kao Task 5):
  - `it('answers a drawn showcase roof')` — `postJson(route('api.assess'), AssessFixtures::request())`:
    - 200 (ugovorni oblik provjerava sljedeći test: nacrtan krov ima `inputs.emapa_building_id: null`, a primjer `173393`, pa ga helper ne bi primio);
    - `production.kwp === ['value' => 3.9, 'src' => 'rules']`, `production.kwh_year.value === 4994.0`, `production.specific_yield.value === 1280.4`;
    - `roof.area_m2.src === 'user'`, `roof.aspect_deg === ['value' => 54.0, 'src' => 'user']`;
    - `recommendation.pack_eligible === true`, `economics.co2_kg_year.value === 3691.0`, `economics.savings_year.value === 508.23`;
    - `sources` ima ključeve `pvgis`, `user`, `rules`, `voltis`, `param:price_per_kwp`, `param:emission_factor_ifi`, `param:usable_factor`, `param:panel_wp_per_m2`, `param:assumed_building_height` (visina nacrtanog krova), `param:network_losses_fee_vt` i `param:network_losses_fee_nt`, a `sources['param:price_per_kwp']['needs_source'] === false`, `sources['param:assumed_building_height']['needs_source'] === true` i `sources.pvgis.date === '2026-12-04'`;
    - `stale === false`, `fetched_at === '2026-12-04T10:45:00Z'`;
    - `json('inputs')` je `toEqual(AssessFixtures::request())`.
  - `it('answers the contract request for an eMapa building with its outline')` — `insertShowcaseEmapa()`, `postJson(route('api.assess'), AssessFixtures::contractRequest())` (`emapa_building_id` 173393 **i** `polygon`):
    - 200 (ne 422) i `expectMatchesContract($response, 'assess.json')`;
    - `json('inputs')` je `toEqual(AssessFixtures::contractRequest())`;
    - `roof.area_m2 === ['value' => 159.93, 'unit' => 'm²', 'src' => 'emapa']`, `roof.aspect_deg === ['value' => 55.0, 'src' => 'voltis']`, `roof.tilt_deg === ['value' => 30.0, 'src' => 'param:default_tilt_sloped']`;
    - `recommendation.variants === []`, `production.kwh_year.value === 4994.0`;
    - `sources` ima `emapa` i `param:default_tilt_sloped`, a nema ključ `user` (korisnik nije dirao nagib ni stranu krova).
  - `it('returns no economics for a roof outside Montenegro')` — `polygon: AssessFixtures::square(42.0683, 19.5126, 10)`, `roof_type: 'flat'` → 200, `json('economics') === null`, `recommendation.regime === 'out_of_scope'`, `production.kwh_year.value === 4994.0`, a `sources` nema `param:price_per_kwp` ni `param:emission_factor_ifi`.
  - `it('marks the chosen power as the user\'s')` — `overrides.kwp: 5` → `production.kwp === ['value' => 5.0, 'src' => 'user']`.
  - `it('refuses consumption too small for a system')` — `consumption.value: 50` → 422, `json('errors')['consumption.value'] === [T5]`, `Assessment::count() === 0`.
  - `it('rejects invalid requests', fn (array $changes, string $field) => …)` — svaki slučaj vraća 422 sa `assertJsonValidationErrors([$field])` i `PvgisFake::calls(...)` je 0 za sve. Dataset:
    - `roof_type: null` → `roof_type`, sa porukom `'Polje tip krova je obavezno.'` (oblik iz `lang/cnr/validation.php`);
    - `roof_type: 'hip'` → `roof_type`;
    - `tilt_deg: 91` → `tilt_deg`;
    - `aspect_deg: 181` → `aspect_deg`;
    - `phases: 2` → `phases`;
    - `consumption.kind: 'kwh_week'` → `consumption.kind`;
    - `consumption: {kind: kwh_monthly, value: null, values: <11 brojeva>}` → `consumption.values`;
    - `overrides.usable_factor: 1.5` → `overrides.usable_factor`;
    - `polygon` uz `building_id: 'ovt-1'` (zgrada upisana) → `polygon` (uz `emapa_building_id` je dozvoljen, vidi test iznad);
    - bez `polygon` i bez id-a → `polygon`;
    - `polygon: null, building_id: 'nema'` → `building_id`;
    - `polygon` sa dvije tačke → `polygon`, poruka T3;
    - `consumption: {kind: bill_monthly_eur, value: 50, values: null}` → `consumption.value`, poruka T1.
  - `it('serves the last result when PVGIS is down')`:
    - prvi POST → 200;
    - `Cache::flush()`, `PvgisFake::down()`, isti POST → 200, `id` je isti kao prvi;
    - `stale === true` i `fetched_at === '2026-12-04T10:45:00Z'`, i kad se `travelTo` pomjeri za 1 h prije drugog POST-a.
  - `it('explains a PVGIS outage without a stored result')` — `PvgisFake::down()` → 503 sa `message === T4`, a `Assessment::count() === 0`.
  - `it('throttles assessments per IP')` — 10 POST-ova sa `{}` → 422, a 11. → 429.

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Assessment/AssessEndpointTest.php`
Expected: FAIL (kontroler vraća 501).

- [ ] **Step 3: Implementiraj `AssessRequest`, `AssessmentPresenter` i `AssessController`** po Interfaces.

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Http/Requests/Assessment app/Http/Controllers/Api/Assessment/AssessController.php app/Services/Assessment/AssessmentPresenter.php tests/Feature/Assessment/AssessEndpointTest.php
git commit -m "feat(assess): POST /api/assess with validation, sources, stale fallback and 503"
```

---

### Task 7: `GET /api/assessments/{assessment}/pack`

**Files:**
- Create: `app/Services/Assessment/PackPresenter.php`
- Modify: `app/Http/Controllers/Api/Assessment/AssessmentPackController.php` (placeholder Faze A), `routes/api/assess.php` (`->whereUuid('assessment')` na ruti `api.assessments.pack`)
- Test: `tests/Feature/Assessment/AssessmentPackTest.php`

**Interfaces:**
- Consumes: `Assessment` iz Task 5; tabele `parcels` i `buildings_emapa`; `Sources::collect`; `Parameters` (`cedis_decision_days`); `resources/js/fixtures/pack.json`.
- Produces:
  - `PackPresenter::__construct(Parameters $parameters)`; `present(Assessment $a): array`. Oblik je ugovor `pack.json` (tačka 3 gore):

| Ključ | Izvor vrijednosti |
|---|---|
| `assessment_id` | `id` |
| `eligible` | `rules_fired.pack_eligible` |
| `regime` | `rules_fired.regime` |
| `building_type` | `inputs.building_type` |
| `location`, `parcel_no`, `cadastral_municipality` | parcela pa eMapa zgrada (vidi ispod); `src 'emapa'`; bez podatka `{value: null, src: 'user'}`; `location` je opština |
| `centroid`, `in_montenegro` | kolone `lat`, `lng`, `in_montenegro` |
| `installed_kw` | `Sourced::of(rules_fired.kwp, <'user' ili 'rules' kao u presenteru>, 'kW')` |
| `connection_kw` | `Sourced::of(inputs.connection_kw, 'user', 'kW')` |
| `phases` | `inputs.phases` |
| `kwh_year`, `kwh_month` | kolone, `src 'pvgis'`, `unit 'kWh'` |
| `cedis_decision_days` | `Sourced::of(value('cedis_decision_days'), 'param:cedis_decision_days', 'days')` |
| `assessed_at` | `fetched_at` (ISO 8601 Zulu) |
| `sources` | `Sources::collect` nad svim `src` iz odgovora |

    **Parcela:**
    - prvo `parcels` sa `ST_Contains(geom, ST_SetSRID(ST_MakePoint(?, ?), 4326))` (`[lng, lat]`), najmanji `id`;
    - inače red `buildings_emapa`: po `inputs.emapa_building_id`, inače onaj sa `ST_Contains` nad centroidom;
    - inače bez podatka.
  - `AssessmentPackController::__invoke(Assessment $assessment, PackPresenter $presenter): JsonResponse` → 200.

- [ ] **Step 1: Napiši test koji pada** — `AssessmentPackTest` (`beforeEach` kao u Task 5; procjena se pravi preko `app(AssessmentService::class)->assess(AssessFixtures::input(...))`):
  - `it('returns the technical fields of the showcase roof')` — `insertShowcaseParcel()` + procjena nacrtanog krova:
    - 200 i `expectMatchesContract($r, 'pack.json')`;
    - `eligible === true`, `regime === 'net_metering'`;
    - `parcel_no === ['value' => '2090/144', 'src' => 'emapa']`, `cadastral_municipality.value === 'Podgorica III'`, `location.value === 'Podgorica'`;
    - `installed_kw === ['value' => 3.9, 'unit' => 'kW', 'src' => 'rules']`, `connection_kw.value === 11.0`;
    - `kwh_month.value === AssessFixtures::SHOWCASE_KWH_MONTH`, `cedis_decision_days.value === 30.0`;
    - `sources` ima `emapa` i `param:cedis_decision_days`;
    - JSON odgovora ne sadrži ključeve `name`, `jmb`, `phone` ni `email` na bilo kom nivou.
  - `it('falls back to the eMapa building for the parcel')` — bez reda u `parcels`, `insertShowcaseEmapa()` + procjena sa `emapa_building_id: 173393` → `parcel_no.value === '2090/144'`.
  - `it('leaves parcel fields to the user when nothing is known')` — bez parcele i bez eMape → `parcel_no === ['value' => null, 'src' => 'user']`, a `location.value === null`.
  - `it('marks an apartment building as not eligible')` — `building_type: 'apartment_building'` → `eligible === false`.
  - `it('returns 404 for unknown and malformed ids')` — `Str::uuid()` → 404; `'not-a-uuid'` → 404.

- [ ] **Step 2: Pokreni — očekuje se FAIL**

Run: `php artisan test --compact tests/Feature/Assessment/AssessmentPackTest.php`
Expected: FAIL (501, odnosno 500 za `not-a-uuid`).

- [ ] **Step 3: Implementiraj `PackPresenter`, kontroler i `whereUuid` na ruti**

- [ ] **Step 4: Pokreni — očekuje se PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Assessment/PackPresenter.php app/Http/Controllers/Api/Assessment/AssessmentPackController.php routes/api/assess.php tests/Feature/Assessment/AssessmentPackTest.php
git commit -m "feat(assess): technical pack fields for the CEDIS forms"
```

---

### Task 8: `GET /api/assessments/{assessment}`

**Files:**
- Modify: `app/Http/Controllers/Api/Assessment/ShowAssessmentController.php` (prazan kontroler Faze A; ne pravi se nov)
- Modify: `routes/api/assess.php` — na postojeću rutu `api.assessments.show` (Faza A) dodaje se samo `->whereUuid('assessment')`, ako je nema
- Test: `tests/Feature/Assessment/ShowAssessmentTest.php`

**Interfaces:**
- Consumes: `AssessmentPresenter::present` (Task 6).
- Produces: `ShowAssessmentController::__invoke(Assessment $assessment, AssessmentPresenter $presenter): JsonResponse` → 200 sa `present($assessment)` (`stale: false`).

- [ ] **Step 1: Napiši test koji pada**
  - `it('shows a stored assessment in the contract shape')` — `insertShowcaseEmapa()`, prvo `postJson(route('api.assess'), AssessFixtures::contractRequest())`, pa `getJson(route('api.assessments.show', $id))` je 200, `expectMatchesContract($r, 'assess.json')`, `stale === false`, a `id`, `inputs`, `fetched_at` i `production.kwh_year.value === 4994.0` su isti kao u odgovoru POST-a.
  - `it('shows the stored inputs of an older assessment')` — procjena nacrtanog krova (`AssessFixtures::input()`) → `json('inputs')` je `toEqual(AssessInputData::toArray(AssessFixtures::input()))` (assess-ui ih koristi za „Izmijeni podatke" i ponovni pokušaj).
  - `it('returns 404 for unknown and malformed ids')`.
- [ ] **Step 2: Pokreni — očekuje se FAIL** — `php artisan test --compact tests/Feature/Assessment/ShowAssessmentTest.php`
- [ ] **Step 3: Popuni tijelo kontrolera i dodaj `whereUuid` na rutu**
- [ ] **Step 4: Pokreni — očekuje se PASS**
- [ ] **Step 5: Commit** — `feat(assess): GET /api/assessments/{assessment}`

---

### Task 9: `refreshStale` — sedmično osvježavanje

**Files:**
- Modify: `app/Services/Assessment/PvgisAssessmentService.php`
- Test: `tests/Feature/Assessment/RefreshAssessmentsTest.php`

**Interfaces:**
- Consumes: `assess()` (Task 5), `AssessInputData::fromArray` (Task 3); `App\Jobs\RefreshAssessments` (Faza A, tijelo `$service->refreshStale()`); `Roof::factory()->showcase()`.
- Produces: `PvgisAssessmentService::refreshStale(): int`, uz `private const STALE_AFTER_DAYS = 30` (SPEC §11):
  - **Kandidati:** za svaki `roof_id !== null` uzima se njegova najnovija procjena (`created_at`). Kandidat je ona čiji je `fetched_at` stariji od `now() − 30 dana`.
  - **Za svaki kandidat:** `assess(AssessInputData::fromArray($old->inputs))`, zatim nova dobija `roof_id` stare i upisuje se. Brojač raste za 1.
  - **Greške:** `AssessmentUnavailable`, `ValidationException` i `ModelNotFoundException` se hvataju, bilježi se `Log::warning('assessment_refresh_failed', ['assessment' => id, 'reason' => …])` i ide se dalje.
  - Vraća broj osvježenih procjena.

- [ ] **Step 1: Napiši test koji pada** (`beforeEach` kao u Task 5; krov `Roof::factory()->showcase()->create()`; procjena iz servisa kojoj se `roof_id` postavi na id krova):
  - `it('refreshes assessments of saved roofs older than 30 days')` — `travelTo('2027-01-05 10:45:00')`, pa `(new RefreshAssessments)->handle(app(AssessmentService::class))`:
    - krov ima 2 procjene, novija ima `fetched_at` `2027-01-05T10:45:00Z` i isti `kwp` 3,9;
    - `refreshStale()` odmah poslije vraća 0.
  - `it('leaves recent and unsaved assessments alone')` — procjena bez `roof_id` i procjena stara 29 dana → `refreshStale() === 0` i `PvgisFake::calls('PVcalc')` se ne mijenja.
  - `it('keeps going when PVGIS is down')` — dva krova sa starim procjenama, `Cache::flush()`, `PvgisFake::down()` → `refreshStale() === 0`, bez izuzetka, a u bazi ostaje ukupno 2 procjene.
- [ ] **Step 2: Pokreni — očekuje se FAIL** — `php artisan test --compact tests/Feature/Assessment/RefreshAssessmentsTest.php`
- [ ] **Step 3: Implementiraj `refreshStale`**
- [ ] **Step 4: Pokreni — očekuje se PASS**
- [ ] **Step 5: Commit** — `feat(assess): weekly refresh of saved roofs' assessments`

---

### Task 10: PVGIS TMY i `voltis:validate`

**Files:**
- Modify: `app/Services/Sources/Pvgis/HttpPvgisClient.php` (`tmy`)
- Create: `app/Console/Commands/Assessment/ValidateEngineCommand.php` (`php artisan make:command Assessment/ValidateEngineCommand --no-interaction`), `tests/Feature/Assessment/Fixtures/pvgis_tmy_48h.json`
- Test: `tests/Feature/Assessment/{PvgisTmyTest,ValidateEngineCommandTest}.php`

**Interfaces:**
- Consumes: `WeatherHour(CarbonImmutable $ts, float $ghi, float $dni, float $dhi, float $tempC, float $windMs)`; pravilo iz ugovora: `ts = time(UTC) + irradiance_time_offset h + 30 min`; `App\Contracts\PvEngineClient::validate(ValidateRequest $r): ValidateResult`, gdje je `ValidateRequest(array $roof, array $tmy, float $pvgisKwhYear, array $model)`, `roof` je u obliku pv-engine `RoofIn`, a `tmy` je `list<WeatherHour>` (vidi plan `series`); model `Roof`.
- Produces:
  - `HttpPvgisClient::tmy(float $lat, float $lng): array` (`list<WeatherHour>`):
    - poziv je `GET tmy?lat&lon&usehorizon=1&outputformat=json`, `timeout(60)`, bez keša;
    - za svaki red `outputs.tmy_hourly[]`: `ts` = `CarbonImmutable::createFromFormat('Ymd:Hi', time(UTC), 'UTC')->addSeconds((int) round(offset × 3600) + 1800)`, gdje je `offset` = `inputs.location.irradiance_time_offset`; `ghi` = `G(h)`, `dni` = `Gb(n)`, `dhi` = `Gd(h)`, `tempC` = `T2m`, `windMs` = `WS10m`;
    - ako `irradiance_time_offset` nedostaje, baca `SourceUnavailable('pvgis', 'tmy without irradiance_time_offset')`.
  - `voltis:validate {--roof=* : roof ids; default: every roof of the demo user}`; `handle(PvgisClient $pvgis, PvEngineClient $engine, Parameters $parameters): int`. Za svaki krov:
    - centroid iz `ST_Centroid(geom)`;
    - `tmy(lat, lng)`;
    - `pvcalc(new PvcalcRequest(lat, lng, tilt_deg, aspect_deg, 1.0, system_loss × 100, horizon_json))`;
    - `validate(new ValidateRequest($roof, $tmy, pv.kwhYear, $model))`. Ovdje je `$roof = ['id' => (string) id, 'cell' => grid_cell, 'lat' => lat, 'lon' => lng, 'tilt' => tilt_deg, 'aspect' => aspect_deg, 'kwp' => 1.0, 'gamma_pdc' => gamma_pdc, 'loss' => system_loss, 'horizon' => horizon_json]`, a `$model = ['albedo', 'faiman_u0', 'faiman_u1']` iz `parameters`. Parametar bez vrijednosti daje `MissingParameter`.

    Ispis je tabela `['roof', 'engine kWh/kWp', 'PVGIS kWh/kWp', 'diff %']` sa po 1 decimalom. Krov bez `horizon_json` ili sa `SourceUnavailable` dobija red `[id, '—', '—', '<razlog>']`. Komanda vraća `FAILURE` ako je bar jedan krov pao, inače `SUCCESS`.

- [ ] **Step 1: Snimi TMY** (jednom, sa mreže, van testova)

```bash
curl -sf 'https://re.jrc.ec.europa.eu/api/v5_3/tmy?lat=42.432260&lon=19.277240&usehorizon=1&outputformat=json' \
  | php -r '$d = json_decode(stream_get_contents(STDIN), true); $d["outputs"]["tmy_hourly"] = array_slice($d["outputs"]["tmy_hourly"], 0, 48); echo json_encode($d, JSON_PRETTY_PRINT | JSON_UNESCAPED_SLASHES | JSON_UNESCAPED_UNICODE);' \
  > tests/Feature/Assessment/Fixtures/pvgis_tmy_48h.json
php -r '$d = json_decode(file_get_contents("tests/Feature/Assessment/Fixtures/pvgis_tmy_48h.json"), true); var_dump($d["inputs"]["location"]["irradiance_time_offset"] ?? "MISSING", count($d["outputs"]["tmy_hourly"]));'
```

Expected: broj (offset u satima) i `int(48)`. Ako je `MISSING`: `hc send t151 "tok pvgis-assess: PVGIS TMY nema inputs.location.irradiance_time_offset; ugovor WeatherHour za TMY ga traži"` i čekaj odluku.

- [ ] **Step 2: Napiši testove koji padaju**
  - `PvgisTmyTest`:
    - `it('maps the TMY hours with the irradiance offset')` — `PvgisFake::up()`, pa `tmy(42.43226, 19.27724)` ima 48 sati. Za prvi sat se `ts` (do sekunde), `ghi`, `dni`, `dhi`, `tempC` i `windMs` računaju iz prvog reda fixture-a po pravilu iz Interfaces. Upit ima `usehorizon '1'`.
    - `it('refuses a TMY without the offset')` — kopija fixture-a bez `irradiance_time_offset` → `SourceUnavailable`.
  - `ValidateEngineCommandTest` (seed `ParametersSeeder`; krov `Roof::factory()->showcase()->create(['horizon_json' => AssessFixtures::terrain36(), 'aspect_deg' => 54.0])` — strana 54 kao u `pvgis_roof.json`, izuzetak odluke N6; `PvgisFake::up()`):
    - `it('compares the engine with PVGIS for a roof')` — `$this->mock(PvEngineClient::class)` očekuje `validate` jednom. `withArgs` provjerava:
      - `roof['kwp'] === 1.0`, `roof['aspect'] === 54.0`, `roof['tilt'] === 30.0`, `roof['loss'] === 0.14`, `roof['gamma_pdc'] === -0.0029` (seed P1), `roof['cell'] === '42.4375_19.2875'`, `roof['horizon'] === terrain36()`;
      - `count($r->tmy) === 48`, `$r->pvgisKwhYear === 1280.4`;
      - `$r->model === ['albedo' => 0.2, 'faiman_u0' => 25.0, 'faiman_u1' => 6.84]`.

      Mock vraća `new ValidateResult(1275.3, 1280.4, -0.4)`. `artisan('voltis:validate', ['--roof' => [$roof->id]])` → `expectsTable([...], [[(string) $roof->id, '1275.3', '1280.4', '-0.4']])` i izlazni kod 0.
    - `it('reports a roof PVGIS could not serve')` — `PvgisFake::down()`, `Sleep::fake()` → red sa `—` i izlazni kod 1, a `validate` se ne poziva.
- [ ] **Step 3: Pokreni — očekuje se FAIL** — `php artisan test --compact tests/Feature/Assessment/PvgisTmyTest.php tests/Feature/Assessment/ValidateEngineCommandTest.php`
- [ ] **Step 4: Implementiraj `tmy()` i komandu**
- [ ] **Step 5: Pokreni — očekuje se PASS**
- [ ] **Step 6: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Sources/Pvgis/HttpPvgisClient.php app/Console/Commands/Assessment tests/Feature/Assessment
git commit -m "feat(pvgis): TMY hours and voltis:validate against pv-engine"
```

---

### Task 11: Završna provjera i javljanje

**Files:**
- Modify: `tests/Feature/Foundation/ContainerTest.php` — brišu se samo redovi `// tok: pvgis-assess` (`PvgisClient`, `AssessmentService`)
- Modify: `tests/Feature/Contract/*` — skida se samo `->skip('tok: pvgis-assess')`

- [ ] **Step 1: Spoji `main`** — `git merge --no-edit main`. Sve testove pokreni ponovo poslije spajanja.
- [ ] **Step 2: Skini svoje oznake** — obriši redove `// tok: pvgis-assess` iz dataseta `NotImplemented` u `ContainerTest.php`. Ukloni `->skip('tok: pvgis-assess')` iz `tests/Feature/Contract/*` (`grep -rn "tok: pvgis-assess" tests/` poslije toga ne vraća ništa). Ništa drugo u tim fajlovima ne mijenjaj.
- [ ] **Step 3: Ugovorni testovi**

Run: `php artisan test --compact tests/Feature/Contract tests/Feature/Foundation/ContainerTest.php`
Expected: PASS. Pripremu stanja za `api.assess`, `api.assessments.show` i `api.assessments.pack` je napisala Faza A Task 9 (red `buildings_emapa` 173393, `Http::fake` za `printhorizon*` i `PVcalc*`, tijelo `assess.request.json`, `Assessment::factory()->showcase()`); tok je ne dira. Ako ugovorni test pada zbog te pripreme, a ne zbog odgovora toka (npr. `Http::fake` za `PVcalc*` hvata i `optimalangles`, nema seed-a granice, factory red nema ključ iz sekcije „Ugovor", ili `/pack` nema parcelu jer priprema nema red `parcels`/`buildings_emapa`), test ne mijenjaj. Pošalji `hc send t151 "tok pvgis-assess: ugovorni test <ime> pada zbog <uzrok>; treba <minimalna izmjena>"` i čekaj odgovor.

- [ ] **Step 4: Pune provjere**

```bash
php artisan test --compact
vendor/bin/pint --dirty --format agent
vendor/bin/phpstan analyse
```

Expected: testovi PASS ili SKIPPED (skip samo `tok: <drugi tok>`); pint bez preostalih izmjena; `[OK] No errors`.

- [ ] **Step 5: Vlasništvo**

Run: `git diff --name-only main...HEAD`
Expected: samo `app/Services/Sources/Pvgis/**`, `app/Services/Assessment/**`, `app/Http/Controllers/Api/Assessment/**`, `app/Http/Requests/Assessment/**`, `routes/api/assess.php`, `app/Console/Commands/Assessment/**`, `tests/Feature/Assessment/**`, `tests/Feature/Foundation/ContainerTest.php` i `tests/Feature/Contract/*`.

- [ ] **Step 6: Commit** — `test(assess): enable pvgis-assess contract checks`
- [ ] **Step 7: Javi orkestratoru**

```bash
hc send t151 "tok pvgis-assess: gotovo, stream/pvgis-assess, PvgisClient (keš 30 d, 2 ponovna pokušaja, TMY) + AssessmentService + POST /api/assess (stale/503) + /pack + voltis:validate; <N> testova u tests/Feature/Assessment; R6 varijante, economics null van CG"
```
