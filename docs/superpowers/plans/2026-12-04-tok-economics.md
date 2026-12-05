# Tok `economics` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Popuniti tri ugovora Faze A — `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter` — tako da procjena (`pvgis-assess`) dobije investiciju, godišnju uštedu sa PDV-om računatu **mjesečno po tarifama i po zakonu** (neto mjerenje sa energetskim depozitom, neto obračun), rok povrata, CO₂ i godišnju potrošnju iz unosa korisnika, bez ijedne tarife u kodu.

**Architecture:** Tri klase u `app/Services/Economics/` čitaju sve brojeve preko `App\Support\Parameters`. Mala vrijednosna klasa `TariffSnapshot` čita grupu ključeva na jedan datum i kaže koji nemaju vrijednost ili čekaju izvor. Ušteda se računa za prvu godinu rada, mjesec po mjesec kroz obračunski period april–mart (odluka P4), sa vrijednostima važećim na dan početka rada; u eurima je samo kad su svi korišćeni parametri potvrđeni, inače `null` (investicija i raspodjela kWh se i dalje vraćaju). Testovi su Feature testovi (čitaju tabelu `parameters`) u `tests/Feature/Economics/`. Svaki očekivani broj u testovima je izlaz referentne skripte `docs/superpowers/plans/review/economics_reference.py` (tačna implementacija P4 u Pythonu).

**Potrošači:** servise poziva samo `pvgis-assess` i rezultat čuva u `assessments.economics` (oblik kolone propisuje plan `pvgis-assess`, oblik `breakdown` ovaj plan). Landing čita CO₂ iz sačuvanog `assessments.economics` i ne zove `Co2Calculator`.

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, PostgreSQL (tabela `parameters`), Larastan nivo 7.

**Spec:** `docs/SPEC.md` §7 (R4, R5, R8), §8, §16, §20; `docs/superpowers/specs/2026-12-04-voltis-design.md` §6.2 (`economics` u odgovoru), §10, §12.2, §13 (odluke tima: IFI, PDV); plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 5 (`Parameters`), Task 6 (parametri), Task 7 (ugovori), Task 9 (`assess.json`); `docs/design/data/real-data.json` (`pvgis`, `example_inputs`, `economics`); odluke orkestratora od 4.12.2026 (ispod) i P1–P6 od 5.12.2026 (`docs/superpowers/plans/review/2026-12-04-odluke.md`, „Treći krug"; vrijednosti iz `review/2026-12-05-tarife-istrazivanje.md`).

**Referentna skripta:** `python3 docs/superpowers/plans/review/economics_reference.py` (iz korijena repozitorijuma; ulaz `real-data.json` `pvgis.kwh_month` i tabela P1, izlaz JSON). Uz svaki test ispod stoji ključ slučaja iz `cases` (odnosno `converter_kwh_year`). Kad implementacija da drugi broj, prvo se pokrene skripta; broj u testu se ne mijenja napamet. `near_ties` u izlazu mora biti prazan.

## Zahtjev za izmjenu ugovora — riješeno (4.12.2026, dopunjeno 5.12.2026 po P1–P6)

Sve stavke su prihvaćene i upisane u Fazu A ili u plan `pvgis-assess`. Nema otvorenih grana: svaka razlika od ovoga u Task 1 je stop.

1. **`ContainerTest` — prihvaćeno.** Provjera `NotImplemented` je dataset sa redom po interfejsu (komentar `// tok: economics`); tok briše samo svoje redove (Task 6).
2. **Parametri — P1/P2.** Faza A (Task 6) seed-uje stvarne vrijednosti bez PDV-a: `energy_price_vt` 0.052424, `energy_price_nt` 0.026212; `network_fee_vt`/`_nt`, `network_losses_fee_vt`/`_nt` i `fixed_fee_monthly_le_8kw`/`_16kw`/`_34_5kw` po jedan red za 2026-01-01, 2027-01-01 i 2028-01-01 (bez `valid_to`); `oie_fee` 0.00473, `oie_free_kwh_month` 300, `discount_rate_a` 0.38, `discount_rate_b` 0.215, `discount_max_kwh_period` 500, `vat_rate` 0.21, `consumption_nt_share` 0.36, `price_per_kwp` 1300 (sa PDV-om), `emission_factor_ifi` 0.739 — sve `needs_source = false`. Ključ `network_losses_fee` više ne postoji: dijeli se na `network_losses_fee_vt` i `network_losses_fee_nt` (P2), a stavka `items.network_losses_fee` u `breakdown` ostaje jedna (zbir VT + NT).
3. **Oblik `Economics::$breakdown` — prihvaćeno, sa dopunom `valid_on` i `items.vat`.** Faza A pravi `economics.breakdown` u `assess.json` po ovom primjeru (krov 2090/144, seed P1, 5.000 kWh/god, bez popusta, procjena 4.12.2026); to je i stvaran ishod `calculate()` nad `ParametersSeeder`-om (skripta: `cases.showcase_seed`):

   ```json
   {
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
   ```

   TS tip (Faza A) i dalje dozvoljava `null` gdje i PHP oblik u Task 3 (`items.*`, `months[].savings`, `nt_share`, `discount.key`/`rate`) — u stanju `awaiting_tariffs` ta polja su `null`.
4. **`ConsumptionConverter` prima priključnu snagu — prihvaćeno.** Fiksna mjesečna naknada zavisi od stepena priključka, pa je potpis u Fazi A (Task 7) `toAnnualKwh(Consumption $c, float $connectionKw): ?float`; `pvgis-assess` prosljeđuje `AssessInput::$connectionKw`.
5. **Usklađivanje plana `pvgis-assess` — urađeno.** Tamošnji test `values savings with the seeded tariffs, but not outside Montenegro` za krov 2090/144 sa seed-om P1 očekuje `savings_year` **508.23** i `payback_years` **10.0** (vrijeme testa 4.12.2026) — isti brojevi kao Task 4 ovdje.
6. **`EconomicsInput` dobija mjesečnu potrošnju (P4).** Posljednje polje je `?array $consumptionKwhMonth = null` (Faza A Task 7): 12 vrijednosti kad je korisnik unio `kwh_monthly`, inače `null`. `pvgis-assess` prosljeđuje `consumption.values` za `kind = kwh_monthly`.

**Odluke** — prihvaćene od orkestratora (4.12.2026), zamijenjene ili dopunjene odlukama P1–P6 (5.12.2026):
- Veći od dva popusta (38 %).
- Režim iz `kwp` i pragova `simplified_max_kw` / `prosumer_max_kw` (16/50 kW, P3). Prag od 16 kW se poredi sa kWp sistema (P6: pretpostavka da je snaga invertora ≈ kWp).
- **Ušteda se računa mjesečno, po zakonu** (P4; čl. 63, 66 st. 2, 68, 69), umjesto godišnjeg prosjeka: obračunski period počinje u aprilu; proizvodnja nedjeljom ide u NT (`nt_share_sunday`), potrošnja se dijeli po `consumption_nt_share`; mjesečna potrošnja je unos korisnika (`consumptionKwhMonth`) kad postoji, inače godišnja / 12.
- **Neto mjerenje** (≤ `simplified_max_kw`): energetski depozit u kWh po tarifi prenosi se kroz mjesece; ostatak na kraju perioda (mart) plaća se po `energy_price_vt`/`_nt`, bez mreže, bez popusta i bez PDV-a (stavka `surplus_energy`, knjiži se u mart). **Neto obračun** (≤ `prosumer_max_kw`): bez kWh depozita; mjesečni višak po tarifi × `energy_price_t × (1 − net_billing_discount)` je novčani kredit tog mjeseca (stavka `surplus_energy`).
- Račun mjeseca po tarifi: energija + mrežni kapacitet + gubici po tarifi; OIE `max(0, kWh mjeseca − oie_free_kwh_month) × oie_fee`; popust `−rate × energija` samo kad mjesec ima ≤ `discount_max_kwh_period` kWh (sve ili ništa, i prije i poslije solara); fiksni dio se ne računa (isti prije i poslije).
- PDV (`vat_rate`) ide na razliku računa; `surplus_energy` je bez PDV-a.
- Račun → kWh bez popusta.
- Datum važenja `valid_on` = danas (`Europe/Podgorica`) + `cedis_decision_days` — najraniji početak rada (CEDIS odlučuje u 30 dana). Za 4.12.2026 to je 3.1.2027, pa važe mrežne cijene od 1.1.2027 (seed P1), a cijena energije iz reda 2026 (bez kraja važenja). `price_per_kwp`, pragovi i tarife se čitaju na taj datum i važe za cijelu prvu godinu; CO₂ i konverzija računa na današnji (račun je izdat po današnjim cijenama).
- Stepen fiksne naknade se čita iz imena ključa `fixed_fee_monthly_le_<granica>kw` (`34_5` = 34,5), pa granice nijesu u kodu: bira se najmanja granica ≥ priključne snage; iznad najveće → `null`.
- Kad za ključ važi više redova, `Parameters::get` vraća red sa najkasnijim `valid_from` ≤ datum (Faza A Task 5). Nove cijene se dodaju kao novi red bez zatvaranja starog (tako P1 upisuje 2027. i 2028.); testovi u Task 4 to koriste.
- Van Crne Gore `pvgis-assess` vraća cijeli blok `economics` (uključujući `breakdown`) kao `null`. Servisi ovog toka ne znaju za lokaciju i `EconomicsInput` ostaje bez `inMontenegro`; `breakdown.regime` zato nikad ne protivreči `recommendation.regime: out_of_scope`.

## Global Constraints

- Tok mijenja **samo** `app/Services/Economics/` i `tests/Feature/Economics/` (izuzetak: Task 6 Step 2–3, skidanje sopstvenih `skip`/redova po pravilu 6 README-a).
- „Nema konstanti u kodu" (SPEC §0.4): svaka cijena, tarifa, udio, prag, granica stepena i faktor se čita preko `App\Support\Parameters`; u kodu stoje samo imena ključeva i početak obračunskog perioda (april, čl. 63 st. 4).
- Parametar sa `value = null` nikad ne obara računicu — rezultat je `null` do UI-ja; nepostojeći ključ baca `MissingParameter` (ponašanje `Parameters::get`, Faza A Task 5).
- „Ušteda u eurima se ne prikazuje dok tarife imaju `needs_source=true`" (dizajn spec §12.2, §6.2): `savingsYear` i `paybackYears` su `null` dok bilo koji parametar korišćen za uštedu ima `value = null` ili `needs_source = true`. Investicija se vraća i kad `price_per_kwp` ima `needs_source = true` (UI je označi „nepotvrđeno").
- Ušteda je **sa PDV-om** na razliku računa (`vat_rate`, dizajn spec §13), a višak bez PDV-a; za prvu godinu rada, sa vrijednostima važećim na `valid_on` (`Parameters::get($key, $validOn)`).
- CO₂ je jedna vrijednost po `emission_factor_ifi` (0,739, IFI v3.2; dizajn spec §13); `gridLow` i `gridHigh` su uvijek `null`.
- Zaokruživanje: EUR na 2 decimale, kWh na 1, godine na 1, kg CO₂ na 0 (PHP `round`, pola od nule). Zaokružuju se samo vrijednosti koje se vraćaju; računa se nezaokruženim.
- Testovi koji provjeravaju stanje „tarife čekaju potvrdu" ne oslanjaju se na seed: sami postave ključ na `null` ili `needs_source = true` (P5).
- Servisi ne vraćaju tekst za korisnike — samo kodove (`status`, `regime`, ključevi parametara); UI ih prevodi.
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` je globalno u `tests/Pest.php`).
- PHP: vitičaste zagrade uvijek, promocija svojstava u konstruktoru, eksplicitni povratni tipovi, PHPDoc array shape-ovi (Larastan nivo 7), `vendor/bin/pint --dirty --format agent` prije svakog commita.

## Review Focus

1. **Parametar ima broj, ali `needs_source = true`** (uključujući `vat_rate`, `oie_free_kwh_month` i `consumption_nt_share`) — korisnik ne smije vidjeti uštedu u eurima dok tim ne potvrdi izvor; investicija se ipak prikazuje. → test u Task 3.
2. **Promjena cijena 1.1.2027** — procjena urađena u decembru 2026. mora koristiti mrežne cijene važeće na početku rada (3.1.2027, red 2027 iz seed-a), a procjena iz novembra 2026. one iz 2026.; redovi ostaju otvoreni (`valid_to = null`), a pobjeđuje kasniji `valid_from`. → testovi u Task 4.
3. **Depozit po tarifi i kraj perioda** — VT višak radnim danom ne pokriva NT potrošnju; ostatak depozita se plaća u martu samo po cijeni energije, bez PDV-a; potrošnja 0; OIE prag 300 kWh mjesečno (granični) i popust do 500 kWh (sve ili ništa — solar može mjesec spustiti ispod praga i donijeti popust). → testovi u Task 4.
4. **Mjesečni račun manji od PDV-a i fiksne naknade, račun tačno oko praga od 300 kWh, priključak iznad 34,5 kW** — 0 kWh (nikad negativno), obje grane formule, `null` bez stepena. → testovi u Task 5.
5. **Snaga tačno na granici 16 kW ili 50 kW** — 16,00 je neto mjerenje, 16,01 neto obračun, 50,00 neto obračun, 50,01 van obima (ušteda `null`). → test u Task 3.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera)

**Interfaces:**
- Consumes (Faza A, mora postojati tačno ovako):
  - `App\Contracts\SavingsCalculator::calculate(EconomicsInput $in): Economics`
  - `App\Contracts\Co2Calculator::calculate(float $kwhYear): Co2Result`
  - `App\Contracts\ConsumptionConverter::toAnnualKwh(Consumption $c, float $connectionKw): ?float`
  - `App\Contracts\Data\EconomicsInput(float $kwp, float $kwhYear, array $kwhMonth, float $annualConsumptionKwh, bool $hasDiscount, ?float $pricePerKwpOverride, ?array $consumptionKwhMonth = null)`
  - `App\Contracts\Data\Economics(?float $investment, ?float $savingsYear, ?float $paybackYears, array $breakdown, array $sourceKeys)`
  - `App\Contracts\Data\Co2Result(?float $ifi, ?float $gridLow, ?float $gridHigh)`
  - `App\Contracts\Data\Consumption(string $kind, ?float $value, ?array $values)` — `kind`: `kwh_year`|`bill_monthly_eur`|`kwh_monthly`
  - `App\Support\Parameters::get(string $key, ?CarbonInterface $at = null): ParameterValue` (važeći red: `valid_from` ≤ datum i `valid_to` null ili ≥ datum; od više važećih pobjeđuje najkasniji `valid_from`; nijedan → `MissingParameter`), `value(string $key): ?float`, `all(): Collection<ParameterValue>` (singleton, keš 10 min, ključ `voltis.parameters`); `ParameterValue->key: string`, `->value: ?float`, `->needsSource: bool`
  - Vezivanje u `VoltisServiceProvider`: ugovori → `App\Services\Economics\{NetMeteringSavingsCalculator, EmissionFactorCo2Calculator, TariffConsumptionConverter}`
  - `Database\Seeders\ParametersSeeder` sa ključevima i redovima iz Faze A Task 6 (46 ključeva, 60 redova; mrežne cijene i fiksni dio za 2026, 2027. i 2028; vrijednosti P1 iz Zahtjeva 2)

- [ ] **Step 1: Grana, tag i baze**

Run: `git branch --show-current && git merge-base --is-ancestor faza-a HEAD && echo faza-a-ok && grep DB_DATABASE .env .env.testing`
Expected: `stream/economics`, `faza-a-ok`, `.env:DB_DATABASE=voltis_economics`, `.env.testing:DB_DATABASE=voltis_economics_testing`

- [ ] **Step 2: Potpisi ugovora**

Run: `cat app/Contracts/{SavingsCalculator,Co2Calculator,ConsumptionConverter}.php app/Contracts/Data/{EconomicsInput,Economics,Co2Result,Consumption}.php`
Expected: potpisi i redosljed polja tačno kao u Interfaces iznad. Svaka razlika: `hc send t151 "tok economics: ugovor se razlikuje od plana: <razlika>"` i stani.

- [ ] **Step 3: Parametri i provjera `NotImplemented`**

Run: `grep -rhoE "vat_rate|consumption_nt_share|fixed_fee_monthly_le_[0-9_]+kw|oie_free_kwh_month|discount_max_kwh_period|cedis_decision_days|emission_factor_ifi|network_losses_fee_[nv]t" database/seeders/ | sort -u | wc -l; grep -rhoE "network_losses_fee[^_]" database/seeders/ | wc -l; grep -c "tok: economics" tests/Feature/Foundation/ContainerTest.php; grep -n "tok: economics" tests/Feature/Foundation/ContainerTest.php`
Expected: `11` (različitih ključeva, bez obzira na raspored seedera); `0` (nema starog ključa `network_losses_fee`); `3`; tri reda dataset-a — za `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter`. Ako nešto fali: `hc send t151 "tok economics: <šta fali>"` i nastavi.

- [ ] **Step 4: Testovi Faze A prolaze**

Run: `php artisan migrate:fresh --seed && php artisan test --compact`
Expected: sve PASS ili SKIPPED (skip samo sa razlogom `tok: …`). Ako nešto pada: `hc send t151` sa izlazom i stani.

---

### Task 2: Test pomoćnik i CO₂

**Files:**
- Create: `tests/Feature/Economics/EconomicsFixture.php`
- Modify: `app/Services/Economics/EmissionFactorCo2Calculator.php`
- Test: `tests/Feature/Economics/Co2CalculatorTest.php`

**Interfaces:**
- Consumes: `Parameters::get()` (Task 1).
- Produces:
  - `Tests\Feature\Economics\EconomicsFixture` (final, samo statičko; vrijednosti su izmišljene **samo za testove**):
    - `SHOWCASE_KWH_MONTH = [246.0, 273.0, 409.0, 468.0, 533.0, 569.0, 620.0, 578.0, 460.0, 374.0, 244.0, 219.0]` (`real-data.json` → `pvgis.kwh_month`)
    - `TARIFFS = ['energy_price_vt' => 0.10, 'energy_price_nt' => 0.05, 'network_fee_vt' => 0.04, 'network_fee_nt' => 0.02, 'network_losses_fee_vt' => 0.02, 'network_losses_fee_nt' => 0.01, 'oie_fee' => 0.01, 'oie_free_kwh_month' => 300.0, 'vat_rate' => 0.21, 'consumption_nt_share' => 0.3]` — sve što ušteda neto mjerenja bez popusta i konverzija računa traže (osim `nt_share_sunday`, koji ostaje iz seed-a); u skripti je to `TARIFFS`
    - `DISCOUNT = ['discount_rate_a' => 0.38, 'discount_rate_b' => 0.215, 'discount_max_kwh_period' => 500.0]`
    - `setParameters(array<string, ?float> $values, bool $needsSource = false, string $validFrom = '2026-01-01', bool $replaceHistory = true): void` — za svaki ključ: kad je `$replaceHistory`, prvo `DB::table('parameters')->where('key', $key)->delete()` (briše i redove za 2027. i 2028. iz `ParametersSeeder`-a, pa testna vrijednost važi na svaki datum); zatim `DB::table('parameters')->updateOrInsert(['key' => $key, 'valid_from' => $validFrom], ['value' => …, 'needs_source' => …, 'valid_to' => null, 'source_label' => 'test'])`. Na kraju `Cache::forget('voltis.parameters')` i `app()->forgetInstance(Parameters::class)` (singleton i keš bi inače vratili stare vrijednosti). Sa `replaceHistory: false` dodaje se red uz postojeće (test datuma važenja u Task 4).
    - `input(float $kwp = 3.9, float $kwhYear = 4994.0, ?array $kwhMonth = null, float $annualConsumptionKwh = 5000.0, bool $hasDiscount = false, ?float $pricePerKwpOverride = null, ?array $consumptionKwhMonth = null): EconomicsInput` — `null` mjeseci → `SHOWCASE_KWH_MONTH`.
  - `EmissionFactorCo2Calculator::__construct(Parameters $parameters)`; `calculate(float $kwhYear): Co2Result`.

- [ ] **Step 1: Napiši pomoćnik i test koji pada**

`tests/Feature/Economics/Co2CalculatorTest.php`:

```php
use App\Contracts\Co2Calculator;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

// economics_reference.py: co2_kg_year_showcase (4.994 × 0,739 = 3.690,6)
it('multiplies yearly production by the IFI factor only', function () {
    $result = app(Co2Calculator::class)->calculate(4994.0);

    expect($result->ifi)->toBe(3691.0)
        ->and($result->gridLow)->toBeNull()
        ->and($result->gridHigh)->toBeNull();
});

it('returns null when the factor has no value', function () {
    EconomicsFixture::setParameters(['emission_factor_ifi' => null], needsSource: true);

    expect(app(Co2Calculator::class)->calculate(4994.0)->ifi)->toBeNull();
});

it('gives zero for zero production', function () {
    expect(app(Co2Calculator::class)->calculate(0.0)->ifi)->toBe(0.0);
});

it('rejects negative production', function () {
    expect(fn () => app(Co2Calculator::class)->calculate(-1.0))->toThrow(InvalidArgumentException::class);
});
```

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/Co2CalculatorTest.php`
Expected: FAIL sa `App\Exceptions\NotImplemented`.

- [ ] **Step 3: Implementiraj `EmissionFactorCo2Calculator::calculate(float $kwhYear): Co2Result`**

`ifi = round($kwhYear * emission_factor_ifi)` kao float (važeći danas), `null` kad faktor nema vrijednost; `gridLow` i `gridHigh` uvijek `null` (ključevi ne postoje — odluka tima); `$kwhYear < 0` → `InvalidArgumentException`.

- [ ] **Step 4: Pokreni — PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add tests/Feature/Economics/EconomicsFixture.php tests/Feature/Economics/Co2CalculatorTest.php app/Services/Economics/EmissionFactorCo2Calculator.php
git commit -m "feat(economics): CO2 from the IFI emission factor"
```

---

### Task 3: Investicija, režim, datum važenja, potvrđenost parametara i raspodjela kWh

**Files:**
- Create: `app/Services/Economics/TariffSnapshot.php` (`php artisan make:class Services/Economics/TariffSnapshot --no-interaction`)
- Modify: `app/Services/Economics/NetMeteringSavingsCalculator.php`
- Test: `tests/Feature/Economics/InvestmentAndRegimeTest.php`

**Interfaces:**
- Consumes: `EconomicsFixture` (Task 2), `Parameters::get()`.
- Produces:
  - `App\Services\Economics\TariffSnapshot` (`final readonly`):
    - `public const PRICE_KEYS = ['energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt', 'network_losses_fee_vt', 'network_losses_fee_nt', 'oie_fee'];`
    - `public static function read(Parameters $parameters, array $keys, ?CarbonInterface $at = null): self` — `list<string> $keys`; svaki preko `$parameters->get($key, $at)` (nepoznat → `MissingParameter`).
    - `public function value(string $key): ?float`
    - `public function unconfirmed(): array` — `list<string>` ključeva sa `value === null` ili `needsSource`, redom kao u `$keys`.
    - `public function withoutValue(): array` — `list<string>` ključeva sa `value === null`.
  - `NetMeteringSavingsCalculator::__construct(Parameters $parameters)`; `calculate(EconomicsInput $in): Economics`, gdje je `breakdown`:

    ```php
    /** @return array{
     *   regime: 'net_metering'|'net_billing'|'out_of_scope'|null,
     *   status: 'complete'|'awaiting_tariffs'|'out_of_scope',
     *   valid_on: string,
     *   unconfirmed: list<string>,
     *   nt_share: ?float,
     *   kwh: array{production: float, consumption: float, self_covered: float, surplus: float},
     *   items: array{energy: ?float, network_fee: ?float, network_losses_fee: ?float, oie_fee: ?float, surplus_energy: ?float, discount: ?float, vat: ?float},
     *   discount: array{applied: bool, key: ?string, rate: ?float},
     *   months: list<array{month: int, kwh: float, savings: ?float}>
     * } */
    ```

    `valid_on` je `Y-m-d`. Ključevi za uštedu, redom: `nt_share_sunday`, `consumption_nt_share`, sedam `PRICE_KEYS`, `oie_free_kwh_month`, `vat_rate`, pa `net_billing_discount` (samo u `net_billing`), pa `discount_rate_a`, `discount_rate_b`, `discount_max_kwh_period` (samo kad `hasDiscount`). `sourceKeys` redom: `param:price_per_kwp` (ili `user` kad postoji `pricePerKwpOverride`), `param:simplified_max_kw`, `param:prosumer_max_kw`, `param:cedis_decision_days`, `param:<svaki ključ za uštedu>`, `voltis`.
  - **Mjesečni kWh model** (P4; ovaj Task ga računa za `kwh`, Task 4 nad njim računa eure). Oznake: `s = nt_share_sunday`, `q = consumption_nt_share`, `C = annualConsumptionKwh`, `C_i = consumptionKwhMonth[i] ?? C / 12`, `P_i = kwhMonth[i]`:

    ```text
    za mjesec i redom april, maj, …, decembar, januar, februar, mart        // obračunski period (čl. 63 st. 4)
      P_vt = (1 − s) × P_i,  P_nt = s × P_i                                  // nedjelja je cio dan NT
      C_vt = (1 − q) × C_i,  C_nt = q × C_i
      za t ∈ {vt, nt}:
        prije:          b0_t,i = C_t
        net_metering:   x = C_t − P_t − dep_t;  b_t,i = max(0, x);  dep_t = max(0, −x)   // kWh depozit po tarifi (čl. 66 st. 2, 68), dep na početku = 0
        net_billing:    b_t,i = max(0, C_t − P_t);  višak_t,i = max(0, P_t − C_t)        // bez kWh depozita (čl. 69)
    self_covered = Σ_i Σ_t (b0_t,i − b_t,i)
    surplus      = net_metering: dep_vt + dep_nt poslije marta;  net_billing: Σ_i Σ_t višak_t,i
    ```

    Model važi kad je režim `net_metering` ili `net_billing` i `s` i `q` imaju vrijednost (`needs_source` ovdje ne smeta). Inače (`out_of_scope`, režim `null`, ili `s`/`q` bez vrijednosti) `kwh` je godišnji bilans bez tarifa: `self_covered = min(kwhYear, C)`, `surplus = max(kwhYear − C, 0)`. U modelu je `self_covered + surplus = Σ kwhMonth` (za showcase 4.993, jer su PVGIS mjeseci zaokruženi; `production` je `kwhYear` = 4.994). Referenca: `monthly_kwh_model()` u skripti.

- [ ] **Step 1: Napiši test koji pada**

`tests/Feature/Economics/InvestmentAndRegimeTest.php`:

```php
use App\Contracts\Data\EconomicsInput;
use App\Contracts\SavingsCalculator;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:45', 'Europe/Podgorica'));
    $this->seed(ParametersSeeder::class);
});

$priceKeys = [
    'energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt',
    'network_losses_fee_vt', 'network_losses_fee_nt', 'oie_fee',
];

// economics_reference.py: cases.showcase_awaiting
it('prices the showcase system and waits for tariffs without a value', function () use ($priceKeys) {
    EconomicsFixture::setParameters(array_fill_keys([...$priceKeys, 'vat_rate'], null), needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->investment)->toBe(5070.0)
        ->and($economics->savingsYear)->toBeNull()
        ->and($economics->paybackYears)->toBeNull()
        ->and($economics->breakdown)->toMatchArray([
            'regime' => 'net_metering',
            'status' => 'awaiting_tariffs',
            'valid_on' => '2027-01-03',
            'unconfirmed' => [...$priceKeys, 'vat_rate'],
            'nt_share' => 0.142857,
            'kwh' => ['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 3913.3, 'surplus' => 1079.7],
            'discount' => ['applied' => false, 'key' => null, 'rate' => null],
        ])
        ->and($economics->breakdown['items'])->toHaveKeys(['energy', 'network_fee', 'network_losses_fee', 'oie_fee', 'surplus_energy', 'discount', 'vat'])
        ->and($economics->breakdown['items'])->each->toBeNull()
        ->and($economics->breakdown['months'])->toHaveCount(12)
        ->and($economics->breakdown['months'][6])->toBe(['month' => 7, 'kwh' => 620.0, 'savings' => null])
        ->and($economics->sourceKeys)->toBe([
            'param:price_per_kwp', 'param:simplified_max_kw', 'param:prosumer_max_kw', 'param:cedis_decision_days',
            'param:nt_share_sunday', 'param:consumption_nt_share', 'param:energy_price_vt', 'param:energy_price_nt',
            'param:network_fee_vt', 'param:network_fee_nt', 'param:network_losses_fee_vt', 'param:network_losses_fee_nt',
            'param:oie_fee', 'param:oie_free_kwh_month', 'param:vat_rate', 'voltis',
        ]);
});

it('hides savings while a parameter with a value still needs a source', function () use ($priceKeys) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS, needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->savingsYear)->toBeNull()
        ->and($economics->investment)->toBe(5070.0)
        ->and($economics->breakdown['status'])->toBe('awaiting_tariffs')
        ->and($economics->breakdown['unconfirmed'])->toBe(['consumption_nt_share', ...$priceKeys, 'oie_free_kwh_month', 'vat_rate']);
});

it('uses the price per kWp the user entered', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(pricePerKwpOverride: 1200.0));

    expect($economics->investment)->toBe(4680.0)
        ->and($economics->sourceKeys[0])->toBe('user')
        ->and($economics->sourceKeys)->not->toContain('param:price_per_kwp');
});

it('has no investment when the price per kWp has no value', function () {
    EconomicsFixture::setParameters(['price_per_kwp' => null], needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->investment)->toBeNull()->and($economics->paybackYears)->toBeNull();
});

it('picks the regime from the installed power', function (float $kwp, string $regime, string $status) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: $kwp));

    expect($economics->breakdown['regime'])->toBe($regime)
        ->and($economics->breakdown['status'])->toBe($status);
})->with([
    [16.0, 'net_metering', 'complete'],
    [16.01, 'net_billing', 'complete'],
    [50.0, 'net_billing', 'complete'],
    [50.01, 'out_of_scope', 'out_of_scope'],
]);

// cases.out_of_scope_kwh
it('has no savings out of scope and keeps a yearly kWh balance', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: 50.01));

    expect($economics->savingsYear)->toBeNull()->and($economics->paybackYears)->toBeNull()
        ->and($economics->breakdown['kwh'])
        ->toBe(['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 4994.0, 'surplus' => 0.0]);
});

// cases.seed_consumption_3000_kwh
it('splits production by tariff and month into self-covered and surplus', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(annualConsumptionKwh: 3000.0));

    expect($economics->breakdown['kwh'])
        ->toBe(['production' => 4994.0, 'consumption' => 3000.0, 'self_covered' => 2633.3, 'surplus' => 2359.7]);
});

it('requires discount and net billing parameters when they apply', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);
    EconomicsFixture::setParameters(EconomicsFixture::DISCOUNT, needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: 20.0, hasDiscount: true));

    expect($economics->breakdown['status'])->toBe('awaiting_tariffs')
        ->and($economics->breakdown['unconfirmed'])->toBe(['discount_rate_a', 'discount_rate_b', 'discount_max_kwh_period'])
        ->and($economics->breakdown['discount'])->toBe(['applied' => true, 'key' => 'discount_rate_a', 'rate' => 0.38])
        ->and(array_slice($economics->sourceKeys, -5))->toBe([
            'param:net_billing_discount', 'param:discount_rate_a', 'param:discount_rate_b',
            'param:discount_max_kwh_period', 'voltis',
        ]);
});

it('rejects impossible input', function (EconomicsInput $input) {
    expect(fn () => app(SavingsCalculator::class)->calculate($input))->toThrow(InvalidArgumentException::class);
})->with([
    'eleven months' => fn () => EconomicsFixture::input(kwhMonth: array_fill(0, 11, 400.0)),
    'negative power' => fn () => EconomicsFixture::input(kwp: -1.0),
    'negative production' => fn () => EconomicsFixture::input(kwhYear: -1.0),
    'negative consumption' => fn () => EconomicsFixture::input(annualConsumptionKwh: -1.0),
    'zero user price' => fn () => EconomicsFixture::input(pricePerKwpOverride: 0.0),
    'eleven consumption months' => fn () => EconomicsFixture::input(consumptionKwhMonth: array_fill(0, 11, 400.0)),
    'negative consumption month' => fn () => EconomicsFixture::input(consumptionKwhMonth: [...array_fill(0, 11, 400.0), -1.0]),
]);
```

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/InvestmentAndRegimeTest.php`
Expected: FAIL sa `App\Exceptions\NotImplemented`.

- [ ] **Step 3: Implementiraj `TariffSnapshot` i `NetMeteringSavingsCalculator::calculate()` bez eura**

Redom:
1. Provjera ulaza → `InvalidArgumentException`: `count($kwhMonth) !== 12`, `kwp < 0`, `kwhYear < 0`, `annualConsumptionKwh < 0`, `pricePerKwpOverride !== null && <= 0`, `consumptionKwhMonth !== null` a nije tačno 12 brojeva ≥ 0.
2. `validOn = CarbonImmutable::now('Europe/Podgorica')->startOfDay()->addDays(cedis_decision_days)` (vrijednost važeća danas; bez vrijednosti → 0 dana); zona iz `config('voltis.timezone')`. Svi ostali parametri u ovoj klasi se čitaju na `validOn`.
3. `investment = round(kwp × (override ?? price_per_kwp), 2)`; `null` kad cijena nema vrijednost (`price_per_kwp` je bruto, sa PDV-om — ne dodaje se PDV).
4. Režim: `kwp ≤ simplified_max_kw` → `net_metering`; `≤ prosumer_max_kw` → `net_billing`; inače `out_of_scope`; prag bez vrijednosti → `regime = null` i taj ključ ide u `unconfirmed`.
5. `TariffSnapshot::read()` nad ključevima za uštedu (Interfaces) na `validOn`; `unconfirmed` = `$snapshot->unconfirmed()`.
6. `status`: `out_of_scope` ako je režim van obima; inače `awaiting_tariffs` ako `unconfirmed` nije prazan ili je režim `null`; inače `complete`.
7. `kwh` po mjesečnom kWh modelu iz Interfaces (ili godišnjem bilansu kad model ne važi), sve na 1 decimalu; `consumption = round(C, 1)`, `production = round(kwhYear, 1)`; `nt_share` = vrijednost `nt_share_sunday`.
8. `discount`: `applied = hasDiscount`; `key`/`rate` = veći od dva popusta kad oba imaju vrijednost (pri jednakim `discount_rate_a`), inače `null`.
9. `months[i] = ['month' => i + 1, 'kwh' => round(kwhMonth[i], 1), 'savings' => null]` (kalendarski redosljed, januar prvi); `items` sve `null`; `savingsYear` i `paybackYears` `null` — eure dodaje Task 4.
10. `sourceKeys` tačno kao u Interfaces.

- [ ] **Step 4: Pokreni — PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Economics/TariffSnapshot.php app/Services/Economics/NetMeteringSavingsCalculator.php tests/Feature/Economics/InvestmentAndRegimeTest.php
git commit -m "feat(economics): investment, regime, validity date, parameter confirmation and monthly kWh split"
```

---

### Task 4: Ušteda u eurima — mjesečni račun po tarifama, depozit, OIE prag, popust, neto obračun, PDV i rok povrata

**Files:**
- Modify: `app/Services/Economics/NetMeteringSavingsCalculator.php`
- Test: `tests/Feature/Economics/NetMeteringSavingsTest.php`

**Interfaces:**
- Consumes: `TariffSnapshot`, `breakdown` oblik, mjesečni kWh model, `validOn` i `status` (Task 3); `EconomicsFixture` (Task 2).
- Produces: kad je `status = complete` — `savingsYear: float`, `items.*: float`, `months[*].savings: float`, `paybackYears: ?float`.

- [ ] **Step 1: Napiši test koji pada**

`tests/Feature/Economics/NetMeteringSavingsTest.php` (komentar iznad testa je ključ slučaja u izlazu `python3 docs/superpowers/plans/review/economics_reference.py`):

```php
use App\Contracts\Data\Economics;
use App\Contracts\SavingsCalculator;
use App\Services\Economics\TariffSnapshot;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:45', 'Europe/Podgorica'));
    $this->seed(ParametersSeeder::class);
});

function savings(mixed ...$input): Economics
{
    return app(SavingsCalculator::class)->calculate(EconomicsFixture::input(...$input));
}

// cases.showcase_seed (P5: krov 2090/144, 5.000 kWh/god, bez popusta, seed P1, valid_on 2027-01-03)
it('values the showcase roof with the seeded tariffs', function () {
    $economics = savings();

    expect($economics->investment)->toBe(5070.0)
        ->and($economics->savingsYear)->toBe(508.23)
        ->and($economics->paybackYears)->toBe(10.0)
        ->and($economics->breakdown['status'])->toBe('complete')
        ->and($economics->breakdown['valid_on'])->toBe('2027-01-03')
        ->and($economics->breakdown['unconfirmed'])->toBe([])
        ->and($economics->breakdown['kwh'])
        ->toBe(['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 3913.3, 'surplus' => 1079.7])
        ->and($economics->breakdown['items'])->toBe([
            'energy' => 186.45, 'network_fee' => 122.83, 'network_losses_fee' => 57.34,
            'oie_fee' => 6.62, 'surplus_energy' => 56.6, 'discount' => 0.0, 'vat' => 78.38,
        ])
        ->and(array_column($economics->breakdown['months'], 'savings'))->toBe([
            36.12, 36.36, 94.18, 38.1, 38.68, 39.0, 39.45, 39.08, 38.03, 37.26, 36.1, 35.88,
        ]);
});

// cases.showcase_seed_assessed_nov
it('uses the 2026 network prices for a system that starts in 2026', function () {
    $this->travelTo(CarbonImmutable::parse('2026-11-01 10:00', 'Europe/Podgorica'));

    $economics = savings();

    expect($economics->breakdown['valid_on'])->toBe('2026-12-01')
        ->and($economics->breakdown['items']['network_fee'])->toBe(139.34)
        ->and($economics->breakdown['items']['network_losses_fee'])->toBe(68.04)
        ->and($economics->savingsYear)->toBe(541.15)
        ->and($economics->paybackYears)->toBe(9.4);
});

describe('with test tariffs', function () {
    beforeEach(fn () => EconomicsFixture::setParameters(EconomicsFixture::TARIFFS));

    // cases.tariffs_default
    it('values covered production at the full bill price with VAT', function () {
        $economics = savings();

        expect($economics->savingsYear)->toBe(841.56)
            ->and($economics->paybackYears)->toBe(6.0)
            ->and($economics->breakdown['status'])->toBe('complete')
            ->and($economics->breakdown['kwh'])
            ->toBe(['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 4213.3, 'surplus' => 779.7])
            ->and($economics->breakdown['items'])->toBe([
                'energy' => 385.66, 'network_fee' => 154.27, 'network_losses_fee' => 77.13,
                'oie_fee' => 14.0, 'surplus_energy' => 77.97, 'discount' => 0.0, 'vat' => 132.52,
            ]);
    });

    // cases.tariffs_consumption_3000
    it('pays the deposit left at the end of March at the energy price only', function () {
        $economics = savings(annualConsumptionKwh: 3000.0);

        expect($economics->savingsYear)->toBe(693.58)
            ->and($economics->breakdown['items'])->toBe([
                'energy' => 245.66, 'network_fee' => 98.27, 'network_losses_fee' => 49.13,
                'oie_fee' => 0.0, 'surplus_energy' => 217.97, 'discount' => 0.0, 'vat' => 82.54,
            ])
            ->and($economics->breakdown['months'][2]['savings'])->toBe(257.51);
    });

    // cases.tariffs_consumption_0
    it('treats all production as surplus when consumption is zero', function () {
        $economics = savings(annualConsumptionKwh: 0.0);

        expect($economics->savingsYear)->toBe(463.64)
            ->and($economics->breakdown['kwh']['surplus'])->toBe(4993.0)
            ->and($economics->breakdown['items']['network_fee'])->toBe(0.0)
            ->and($economics->breakdown['items']['vat'])->toBe(0.0)
            ->and($economics->breakdown['items']['surplus_energy'])->toBe(463.64)
            ->and(array_column($economics->breakdown['months'], 'savings'))
            ->toBe([0.0, 0.0, 463.64, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0, 0.0]);
    });

    // cases.tariffs_small_system, cases.tariffs_default, cases.tariffs_consumption_3000
    it('saves the OIE fee only on kWh above the free monthly amount', function () {
        $small = array_map(fn (float $kwh): float => $kwh * 0.2, EconomicsFixture::SHOWCASE_KWH_MONTH);

        expect(savings(kwp: 0.8, kwhYear: 998.6, kwhMonth: $small)->breakdown['items']['oie_fee'])->toBe(9.91)
            ->and(savings()->breakdown['items']['oie_fee'])->toBe(14.0)
            ->and(savings(annualConsumptionKwh: 3000.0)->breakdown['items']['oie_fee'])->toBe(0.0);
    });

    // cases.sunday_only_vt, cases.sunday_only_nt
    it('bills Sunday production at the lower tariff', function (array $prices, float $expected) {
        EconomicsFixture::setParameters([
            ...array_fill_keys(TariffSnapshot::PRICE_KEYS, 0.0), 'vat_rate' => 0.0, 'consumption_nt_share' => 0.142857, ...$prices,
        ]);

        expect(savings(kwp: 5.0, kwhYear: 8400.0, kwhMonth: array_fill(0, 12, 700.0), annualConsumptionKwh: 8400.0)->savingsYear)
            ->toBe($expected);
    })->with([
        'only the higher tariff' => [['energy_price_vt' => 0.10], 720.0],
        'only the lower tariff' => [['energy_price_nt' => 0.07], 84.0],
    ]);

    // cases.tariffs_discount_5000, cases.tariffs_discount_9000
    it('applies the larger discount only in months up to 500 kWh', function (float $consumption, float $discount, float $savingsYear) {
        EconomicsFixture::setParameters(EconomicsFixture::DISCOUNT);

        $economics = savings(annualConsumptionKwh: $consumption, hasDiscount: true);

        expect($economics->breakdown['items']['discount'])->toBe($discount)
            ->and($economics->savingsYear)->toBe($savingsYear)
            ->and($economics->breakdown['discount'])->toBe(['applied' => true, 'key' => 'discount_rate_a', 'rate' => 0.38]);
    })->with([
        'every month inside the band: smaller energy, smaller discount' => [5000.0, -146.55, 664.23],
        'above 500 kWh a month: solar brings months into the band' => [9000.0, 66.86, 1032.53],
    ]);

    // cases.tariffs_net_billing_20kwp
    it('credits net billing surplus every month below the energy price', function () {
        $fivefold = array_map(fn (float $kwh): float => $kwh * 5, EconomicsFixture::SHOWCASE_KWH_MONTH);

        $economics = savings(kwp: 20.0, kwhYear: 24965.0, kwhMonth: $fivefold, annualConsumptionKwh: 10000.0);

        expect($economics->breakdown['regime'])->toBe('net_billing')
            ->and($economics->breakdown['items']['surplus_energy'])->toBe(1408.95)
            ->and($economics->savingsYear)->toBe(3103.09);
    });

    // cases.validity_dec, cases.validity_nov
    it('uses prices valid when the system starts working', function (string $today, string $validOn, float $energy) {
        EconomicsFixture::setParameters(['energy_price_vt' => 0.20], validFrom: '2027-01-01', replaceHistory: false);
        $this->travelTo(CarbonImmutable::parse($today, 'Europe/Podgorica'));

        $economics = savings();

        expect($economics->breakdown['valid_on'])->toBe($validOn)
            ->and($economics->breakdown['items']['energy'])->toBe($energy);
    })->with([
        'assessed in December 2026' => ['2026-12-04 10:45', '2027-01-03', 735.66],
        'assessed in November 2026' => ['2026-11-01 10:00', '2026-12-01', 385.66],
    ]);

    // cases.tariffs_consumption_monthly
    it('uses the monthly consumption the user entered', function () {
        $economics = savings(
            annualConsumptionKwh: 4800.0,
            consumptionKwhMonth: [...array_fill(0, 6, 600.0), ...array_fill(0, 6, 200.0)],
        );

        expect($economics->savingsYear)->toBe(831.53)
            ->and($economics->breakdown['items']['oie_fee'])->toBe(18.0)
            ->and($economics->breakdown['months'][0]['savings'])->toBe(88.34)
            ->and($economics->breakdown['months'][6]['savings'])->toBe(32.91);
    });

    // cases.tariffs_default
    it('books each month its own savings and the deposit payout in March', function () {
        $months = savings()->breakdown['months'];

        expect($months[0]['savings'])->toBe(61.28)
            ->and($months[2]['savings'])->toBe(141.51)
            ->and($months[6]['savings'])->toBe(66.45)
            ->and(array_sum(array_column($months, 'savings')))->toEqualWithDelta(841.56, 0.05);
    });

    // cases.tariffs_zero_production
    it('has no payback without savings', function () {
        $economics = savings(kwhYear: 0.0, kwhMonth: array_fill(0, 12, 0.0));

        expect($economics->savingsYear)->toBe(0.0)
            ->and($economics->paybackYears)->toBeNull()
            ->and(array_column($economics->breakdown['months'], 'savings'))->toBe(array_fill(0, 12, 0.0));
    });
});
```

Pomoćne funkcije `savings()` (ovdje) i `annualKwh()` (Task 5) moraju imati različita imena — Pest učitava sve test fajlove u isti proces.

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/NetMeteringSavingsTest.php`
Expected: FAIL (`savingsYear` je `null`).

- [ ] **Step 3: Dopuni `calculate()` eurima kad je `status = complete`**

Nad kWh modelom iz Task 3 (`b0_t,i`, `b_t,i`, `višak_t,i`, `dep_t` poslije marta). Oznake (vrijednosti na `validOn`): `e_t = energy_price_t`, `n_t = network_fee_t`, `l_t = network_losses_fee_t`, `F = oie_free_kwh_month`, `o = oie_fee`, `D = discount_max_kwh_period`, `rate` = izabrani popust kad `hasDiscount` (inače nema popusta), `nb = net_billing_discount` u `net_billing` (inače 0), `vat = vat_rate`.

```text
Račun mjeseca R(b) za kWh po tarifi b = (b_vt, b_nt), bez fiksnog dijela (isti prije i poslije) i bez PDV-a:
  energy(b)             = b_vt × e_vt + b_nt × e_nt
  network_fee(b)        = b_vt × n_vt + b_nt × n_nt
  network_losses_fee(b) = b_vt × l_vt + b_nt × l_nt
  oie_fee(b)            = max(0, b_vt + b_nt − F) × o                          // granični prag
  discount(b)           = −rate × energy(b)  kad hasDiscount i b_vt + b_nt ≤ D, inače 0   // sve ili ništa
  R(b)                  = zbir pet stavki

za svaki mjesec i:
  diff_i    = R(b0_i) − R(b_i)                                                 // prije − poslije
  credit_i  = net_billing: Σ_t višak_t,i × e_t × (1 − nb);  net_metering: 0
  savings_i = diff_i × (1 + vat) + credit_i
payout = net_metering: Σ_t dep_t × e_t (poslije marta, bez mreže, popusta i PDV-a; čl. 68 st. 5–6);  net_billing: 0
savings_mart += payout

items (bez PDV-a, svaka stavka zaokružena na 2 decimale):
  energy, network_fee, network_losses_fee, oie_fee, discount = Σ_i (stavka(b0_i) − stavka(b_i))   // network_losses_fee = VT + NT
  surplus_energy = Σ_i credit_i + payout
  vat            = vat × Σ_i diff_i
savings_year      = round(Σ_i savings_i, 2)
months[i].savings = round(savings_i, 2)                                        // mart (month 3) nosi i payout
payback_years     = round(investment / savings_year, 1)                        // null kad je investment null ili savings_year ≤ 0
```

`items.discount` je negativan kad solar smanji energiju na koju ide popust, a pozitivan kad tek solar spusti mjesec do `D` (popust se tada dobija na cijelu energiju tog mjeseca). Redosljed ključeva `items` ostaje `energy`, `network_fee`, `network_losses_fee`, `oie_fee`, `surplus_energy`, `discount`, `vat`. Kad `status ≠ complete`, ponašanje iz Task 3 ostaje. Referenca: `calculate()` i `bill()` u `economics_reference.py`.

- [ ] **Step 4: Pokreni — PASS**

Run: `php artisan test --compact tests/Feature/Economics/`
Expected: PASS (i testovi iz Task 2 i 3).

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Economics/NetMeteringSavingsCalculator.php tests/Feature/Economics/NetMeteringSavingsTest.php
git commit -m "feat(economics): monthly savings by tariff with energy deposit, OIE threshold, discount band, net billing, VAT and payback"
```

---

### Task 5: Godišnja potrošnja iz unosa korisnika

**Files:**
- Modify: `app/Services/Economics/TariffConsumptionConverter.php`
- Test: `tests/Feature/Economics/ConsumptionConverterTest.php`

**Interfaces:**
- Consumes: `TariffSnapshot::read()`, `TariffSnapshot::PRICE_KEYS`, `->withoutValue()`, `->value()` (Task 3); `Parameters::all()`; `EconomicsFixture` (Task 2).
- Produces: `TariffConsumptionConverter::__construct(Parameters $parameters)`; `toAnnualKwh(Consumption $c, float $connectionKw): ?float`.

- [ ] **Step 1: Napiši test koji pada**

`tests/Feature/Economics/ConsumptionConverterTest.php` (brojevi: `converter_kwh_year` u izlazu `economics_reference.py`):

```php
use App\Contracts\ConsumptionConverter;
use App\Contracts\Data\Consumption;
use Carbon\CarbonImmutable;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(function () {
    $this->travelTo(CarbonImmutable::parse('2026-12-04 10:45', 'Europe/Podgorica'));
    $this->seed(ParametersSeeder::class);
});

function annualKwh(Consumption $consumption, float $connectionKw = 11.0): ?float
{
    return app(ConsumptionConverter::class)->toAnnualKwh($consumption, $connectionKw);
}

it('passes yearly kWh through without reading tariffs', function () {
    expect(annualKwh(new Consumption('kwh_year', 5000.0, null)))->toBe(5000.0);
});

it('sums twelve monthly readings', function () {
    expect(annualKwh(new Consumption('kwh_monthly', null, array_fill(0, 12, 400.0))))->toBe(4800.0);
});

it('cannot convert a bill while a tariff has no value', function () {
    EconomicsFixture::setParameters(['energy_price_vt' => null], needsSource: true);

    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBeNull();
});

// converter_kwh_year.seed_50eur_11kw (tarife 2026, stepen do 16 kW 1,3832 €)
it('converts a bill with the seeded tariffs', function () {
    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBe(5195.2);
});

// converter_kwh_year.tariffs_*
it('converts a monthly bill with VAT, the fixed fee of the connection tier and the OIE threshold', function (float $bill, float $connectionKw, float $expected) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    expect(annualKwh(new Consumption('bill_monthly_eur', $bill, null), $connectionKw))->toBe($expected);
})->with([
    'above 300 kWh a month, tier up to 16 kW' => [50.0, 11.0, 3524.0],
    'above 300 kWh a month, tier up to 8 kW' => [50.0, 8.0, 3585.1],
    'below 300 kWh a month' => [20.0, 11.0, 1336.4],
    'bill smaller than VAT and the fixed fee' => [1.0, 11.0, 0.0],
]);

it('converts with tariffs that still need a source', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS, needsSource: true);

    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBe(3524.0);
});

it('cannot convert a bill for a connection above every tier', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null), 40.0))->toBeNull();
});

it('rejects malformed consumption', function (Consumption $consumption) {
    expect(fn () => annualKwh($consumption))->toThrow(InvalidArgumentException::class);
})->with([
    'unknown kind' => fn () => new Consumption('kwh_week', 10.0, null),
    'yearly without value' => fn () => new Consumption('kwh_year', null, null),
    'negative yearly' => fn () => new Consumption('kwh_year', -1.0, null),
    'eleven months' => fn () => new Consumption('kwh_monthly', null, array_fill(0, 11, 400.0)),
    'missing month' => fn () => new Consumption('kwh_monthly', null, [...array_fill(0, 11, 400.0), null]),
    'negative month' => fn () => new Consumption('kwh_monthly', null, [...array_fill(0, 11, 400.0), -1.0]),
    'negative bill' => fn () => new Consumption('bill_monthly_eur', -5.0, null),
]);
```

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/ConsumptionConverterTest.php`
Expected: FAIL sa `App\Exceptions\NotImplemented`.

- [ ] **Step 3: Implementiraj `toAnnualKwh(Consumption $c, float $connectionKw): ?float`**

Sve vrijednosti važe danas (`Parameters::get($key)` bez datuma; račun je izdat po današnjim cijenama).
- `kwh_year`: `value` mora postojati i biti ≥ 0 → `round(value, 1)`; ne čita parametre.
- `kwh_monthly`: `values` tačno 12 brojeva, svaki ≥ 0 (bez `null`) → `round(Σ, 1)`; ne čita parametre.
- `bill_monthly_eur`: `value` ≥ 0. `TariffSnapshot::read()` nad `[...PRICE_KEYS, 'oie_free_kwh_month', 'vat_rate', 'consumption_nt_share']`; `withoutValue()` nije prazan → `null` (ugovor: `null` dok tarife nemaju vrijednost; `needs_source` ovdje ne blokira). Stepen: iz `Parameters::all()` (po jedan važeći red po ključu) uzmi ključeve koji odgovaraju `/^fixed_fee_monthly_le_(\d+)(?:_(\d+))?kw$/` (granica `34_5` = 34,5), izaberi najmanju granicu ≥ `$connectionKw`; nema je ili je vrijednost `null` → `null`. Zatim, uz `q = consumption_nt_share`, `F = oie_free_kwh_month` (račun bez popusta, odluka iznad):

  ```text
  net_bill = value / (1 + vat_rate) − fixed_fee
  base     = (1 − q)(energy_price_vt + network_fee_vt + network_losses_fee_vt)
           +      q (energy_price_nt + network_fee_nt + network_losses_fee_nt)
  E        = net_bill ≤ 0         → 0
             net_bill ≤ F × base  → net_bill / base
             inače                → (net_bill + F × oie_fee) / (base + oie_fee)
  result   = round(E × 12, 1)                       // base ≤ 0 → null
  ```
  Referenca: `to_annual_kwh()` u `economics_reference.py`.
- Svaki drugi `kind` i svako kršenje gore → `InvalidArgumentException`.

- [ ] **Step 4: Pokreni — PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Economics/TariffConsumptionConverter.php tests/Feature/Economics/ConsumptionConverterTest.php
git commit -m "feat(economics): annual consumption from kWh, monthly readings or bill"
```

---

### Task 6: Završna provjera i javljanje

**Files:**
- Modify (samo ako postoje, pravilo 6 README-a): `->skip('tok: economics')` u `tests/Feature/Contract/*`; redovi ovog toka u `NotImplemented` datasetu `tests/Feature/Foundation/ContainerTest.php`

- [ ] **Step 1: Spoji `main` ako je orkestrator tražio** — `git merge main` samo ako je stigla poruka „spoji main"; inače preskoči.

- [ ] **Step 2: Ugovorni testovi toka**

Run: `grep -rn "tok: economics" tests/`
Expected: pogoci samo u `ContainerTest` (redovi dataset-a). Ako ih ima i u `tests/Feature/Contract/`: ukloni `->skip('tok: economics')` sa tih testova i pokreni ih — moraju proći.

- [ ] **Step 3: `ContainerTest`**

Obriši redove `NotImplemented` dataset-a za `SavingsCalculator`, `Co2Calculator` i `ConsumptionConverter` (označeni `// tok: economics`), ništa drugo.
Run: `php artisan test --compact tests/Feature/Foundation/ContainerTest.php`
Expected: PASS.

- [ ] **Step 4: Pune provjere**

Run: `php artisan test --compact && vendor/bin/pint --dirty --format agent && vendor/bin/phpstan analyse`
Expected: testovi PASS ili SKIPPED (skip samo `tok: <drugi tok>`); Pint bez izmjena; `[OK] No errors`.

- [ ] **Step 5: Vlasništvo**

Run: `git diff --name-only faza-a...HEAD`
Expected: samo `app/Services/Economics/*`, `tests/Feature/Economics/*`, `tests/Feature/Foundation/ContainerTest.php` i (ako je bilo u Step 2) `tests/Feature/Contract/*`.

- [ ] **Step 6: Commit**

```bash
git add tests/Feature/Foundation/ContainerTest.php tests/Feature/Contract
git commit -m "test(economics): drop placeholder checks for economics services"
```

- [ ] **Step 7: Javi orkestratoru**

```bash
hc send t151 "tok economics: gotovo, stream/economics, SavingsCalculator/Co2Calculator/ConsumptionConverter; ušteda sa PDV-om, null dok parametri čekaju izvor; <broj> testova u tests/Feature/Economics"
```
