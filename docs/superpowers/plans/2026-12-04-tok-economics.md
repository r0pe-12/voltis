# Tok `economics` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Popuniti tri ugovora Faze A — `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter` — tako da procjena (`pvgis-assess`) dobije investiciju, godišnju uštedu sa PDV-om po tarifama i neto mjerenju, rok povrata, CO₂ i godišnju potrošnju iz unosa korisnika, bez ijedne tarife u kodu.

**Architecture:** Tri klase u `app/Services/Economics/` čitaju sve brojeve preko `App\Support\Parameters`. Mala vrijednosna klasa `TariffSnapshot` čita grupu ključeva na jedan datum i kaže koji nemaju vrijednost ili čekaju izvor. Ušteda se računa za prvu godinu rada, sa vrijednostima važećim na dan početka rada; u eurima je samo kad su svi korišćeni parametri potvrđeni, inače `null` (investicija i raspodjela kWh se i dalje vraćaju). Testovi su Feature testovi (čitaju tabelu `parameters`) u `tests/Feature/Economics/`.

**Potrošači:** servise poziva samo `pvgis-assess` i rezultat čuva u `assessments.economics` (oblik kolone propisuje plan `pvgis-assess`, oblik `breakdown` ovaj plan). Landing čita CO₂ iz sačuvanog `assessments.economics` i ne zove `Co2Calculator`.

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, PostgreSQL (tabela `parameters`), Larastan nivo 7.

**Spec:** `docs/SPEC.md` §7 (R4, R5, R8), §8, §16, §20; `docs/superpowers/specs/2026-12-04-voltis-design.md` §6.2 (`economics` u odgovoru), §10, §12.2, §13 (odluke tima: IFI, PDV); plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 5 (`Parameters`), Task 6 (ključevi parametara), Task 7 (ugovori), Task 9 (`assess.json`); `docs/design/data/real-data.json` (`pvgis`, `example_inputs`, `economics`); odluke orkestratora od 4.12.2026 (ispod).

## Zahtjev za izmjenu ugovora — riješeno (4.12.2026)

Sve stavke su prihvaćene i upisane u Fazu A ili u plan `pvgis-assess`. Nema otvorenih grana: svaka razlika od ovoga u Task 1 je stop.

1. **`ContainerTest` — prihvaćeno.** Provjera `NotImplemented` je dataset sa redom po interfejsu (komentar `// tok: economics`); tok briše samo svoje redove (Task 6).
2. **Parametri — prihvaćeno u izmijenjenom obliku.** Faza A seed-uje `vat_rate` (null), `consumption_nt_share` (null), `fixed_fee_monthly_le_8kw` 0.6916, `fixed_fee_monthly_le_16kw` 1.3832, `fixed_fee_monthly_le_34_5kw` 2.9824, `oie_free_kwh_month` 300, `discount_max_kwh_period` 500 (sve `needs_source = true`). Emisioni faktor je samo `emission_factor_ifi` 0.83.
3. **Oblik `Economics::$breakdown` — prihvaćeno, sa dopunom `valid_on` i `items.vat`.** Faza A pravi `economics.breakdown` u `assess.json` po ovom primjeru (krov 2090/144, tarife nepotvrđene, 5.000 kWh/god, procjena 4.12.2026); to je i stvaran ishod `calculate()` nad `ParametersSeeder`-om:

   ```json
   {
     "regime": "net_metering",
     "status": "awaiting_tariffs",
     "valid_on": "2027-01-03",
     "unconfirmed": ["energy_price_vt", "energy_price_nt", "network_fee_vt", "network_fee_nt", "network_losses_fee", "oie_fee", "oie_free_kwh_month", "vat_rate"],
     "nt_share": 0.142857,
     "kwh": { "production": 4994, "consumption": 5000, "self_covered": 4994, "surplus": 0 },
     "items": { "energy": null, "network_fee": null, "network_losses_fee": null, "oie_fee": null, "surplus_energy": null, "discount": null, "vat": null },
     "discount": { "applied": false, "key": null, "rate": null },
     "months": [
       { "month": 1, "kwh": 246, "savings": null }, { "month": 2, "kwh": 273, "savings": null },
       { "month": 3, "kwh": 409, "savings": null }, { "month": 4, "kwh": 468, "savings": null },
       { "month": 5, "kwh": 533, "savings": null }, { "month": 6, "kwh": 569, "savings": null },
       { "month": 7, "kwh": 620, "savings": null }, { "month": 8, "kwh": 578, "savings": null },
       { "month": 9, "kwh": 460, "savings": null }, { "month": 10, "kwh": 374, "savings": null },
       { "month": 11, "kwh": 244, "savings": null }, { "month": 12, "kwh": 219, "savings": null }
     ]
   }
   ```

4. **`ConsumptionConverter` prima priključnu snagu — prihvaćeno.** Fiksna mjesečna naknada zavisi od stepena priključka, pa je potpis u Fazi A (Task 7) `toAnnualKwh(Consumption $c, float $connectionKw): ?float`; `pvgis-assess` prosljeđuje `AssessInput::$connectionKw`.
5. **Usklađivanje plana `pvgis-assess` — urađeno.** Tamošnji test `values savings once tariffs are confirmed, but not outside Montenegro` potvrđuje i `vat_rate` 0.21 i `oie_free_kwh_month` 300 (`needsSource: false`) i za krov 2090/144 očekuje `savings_year` **862.92** i `payback_years` **4.5** (vrijeme testa 4.12.2026) — isti brojevi kao Task 4 ovdje.

**Odluke** — sve prihvaćene od orkestratora (4.12.2026):
- Veći od dva popusta (38 %).
- Režim iz `kwp` i pragova `simplified_max_kw` / `prosumer_max_kw` (16/50 kW).
- Mjesečna ušteda srazmjerno mjesečnoj proizvodnji.
- Račun → kWh bez popusta.
- Mjesečna potrošnja = godišnja / 12 (ugovor nema mjesečni profil). Pokriveni kWh skidaju vrh mjesečne potrošnje, pa naknada za OIE štedi samo na kWh iznad `oie_free_kwh_month`, a popust umanjuje vrijednost samo onih kWh koji padaju do `discount_max_kwh_period`.
- PDV se primjenjuje na sve stavke, uključujući višak.
- Datum važenja `valid_on` = danas (`Europe/Podgorica`) + `cedis_decision_days` — najraniji početak rada (CEDIS odlučuje u 30 dana). Za 4.12.2026 to je 3.1.2027, pa važe cijene od 1.1.2027. `price_per_kwp`, pragovi i tarife se čitaju na taj datum; CO₂ i konverzija računa na današnji (račun je izdat po današnjim cijenama).
- Stepen fiksne naknade se čita iz imena ključa `fixed_fee_monthly_le_<granica>kw` (`34_5` = 34,5), pa granice nijesu u kodu: bira se najmanja granica ≥ priključne snage; iznad najveće → `null`.
- Kad za ključ važi više redova, `Parameters::get` vraća red sa najkasnijim `valid_from` ≤ datum (Faza A Task 5). Nove cijene se dodaju kao novi red bez zatvaranja starog; test u Task 4 to koristi.
- Van Crne Gore `pvgis-assess` vraća cijeli blok `economics` (uključujući `breakdown`) kao `null`. Servisi ovog toka ne znaju za lokaciju i `EconomicsInput` ostaje bez `inMontenegro`; `breakdown.regime` zato nikad ne protivreči `recommendation.regime: out_of_scope`.

## Global Constraints

- Tok mijenja **samo** `app/Services/Economics/` i `tests/Feature/Economics/` (izuzetak: Task 6 Step 2–3, skidanje sopstvenih `skip`/redova po pravilu 6 README-a).
- „Nema konstanti u kodu" (SPEC §0.4): svaka cijena, tarifa, udio, prag, granica stepena i faktor se čita preko `App\Support\Parameters`; u kodu stoje samo imena ključeva.
- Parametar sa `value = null` nikad ne obara računicu — rezultat je `null` do UI-ja; nepostojeći ključ baca `MissingParameter` (ponašanje `Parameters::get`, Faza A Task 5).
- „Ušteda u eurima se ne prikazuje dok tarife imaju `needs_source=true`" (dizajn spec §12.2, §6.2): `savingsYear` i `paybackYears` su `null` dok bilo koji parametar korišćen za uštedu ima `value = null` ili `needs_source = true`. Investicija se vraća i kad `price_per_kwp` ima `needs_source = true` (UI je označi „nepotvrđeno").
- Ušteda je **sa PDV-om** (`vat_rate`, dizajn spec §13) i za prvu godinu rada, sa vrijednostima važećim na `valid_on` (`Parameters::get($key, $validOn)`).
- CO₂ je jedna vrijednost po `emission_factor_ifi` (dizajn spec §13); `gridLow` i `gridHigh` su uvijek `null`.
- Zaokruživanje: EUR na 2 decimale, kWh na 1, godine na 1, kg CO₂ na 0.
- Servisi ne vraćaju tekst za korisnike — samo kodove (`status`, `regime`, ključevi parametara); UI ih prevodi.
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` je globalno u `tests/Pest.php`).
- PHP: vitičaste zagrade uvijek, promocija svojstava u konstruktoru, eksplicitni povratni tipovi, PHPDoc array shape-ovi (Larastan nivo 7), `vendor/bin/pint --dirty --format agent` prije svakog commita.

## Review Focus

1. **Parametar ima broj, ali `needs_source = true`** (uključujući `vat_rate` i `oie_free_kwh_month`) — korisnik ne smije vidjeti uštedu u eurima dok tim ne potvrdi izvor; investicija se ipak prikazuje. → test u Task 3.
2. **Promjena cijena 1.1.2027** — procjena urađena u decembru 2026. mora koristiti cijene važeće na početku rada (3.1.2027), a procjena iz novembra 2026. one iz 2026.; red iz 2026. ostaje otvoren (`valid_to = null`), a pobjeđuje kasniji `valid_from`. → test u Task 4.
3. **Proizvodnja veća od potrošnje, potrošnja 0, ili mjesečna potrošnja ispod 300 / iznad 500 kWh** — višak vrijedi samo energiju; OIE ušteda samo iznad 300 kWh mjesečno; popust samo do 500 kWh. → testovi u Task 4.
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
  - `App\Contracts\Data\EconomicsInput(float $kwp, float $kwhYear, array $kwhMonth, float $annualConsumptionKwh, bool $hasDiscount, ?float $pricePerKwpOverride)`
  - `App\Contracts\Data\Economics(?float $investment, ?float $savingsYear, ?float $paybackYears, array $breakdown, array $sourceKeys)`
  - `App\Contracts\Data\Co2Result(?float $ifi, ?float $gridLow, ?float $gridHigh)`
  - `App\Contracts\Data\Consumption(string $kind, ?float $value, ?array $values)` — `kind`: `kwh_year`|`bill_monthly_eur`|`kwh_monthly`
  - `App\Support\Parameters::get(string $key, ?CarbonInterface $at = null): ParameterValue` (važeći red: `valid_from` ≤ datum i `valid_to` null ili ≥ datum; od više važećih pobjeđuje najkasniji `valid_from`; nijedan → `MissingParameter`), `value(string $key): ?float`, `all(): Collection<ParameterValue>` (singleton, keš 10 min, ključ `voltis.parameters`); `ParameterValue->key: string`, `->value: ?float`, `->needsSource: bool`
  - Vezivanje u `VoltisServiceProvider`: ugovori → `App\Services\Economics\{NetMeteringSavingsCalculator, EmissionFactorCo2Calculator, TariffConsumptionConverter}`
  - `Database\Seeders\ParametersSeeder` sa ključevima iz Faze A Task 6 (uključujući one iz Zahtjeva 2), `valid_from = 2026-01-01`

- [ ] **Step 1: Grana, tag i baze**

Run: `git branch --show-current && git merge-base --is-ancestor faza-a HEAD && echo faza-a-ok && grep DB_DATABASE .env .env.testing`
Expected: `stream/economics`, `faza-a-ok`, `.env:DB_DATABASE=voltis_economics`, `.env.testing:DB_DATABASE=voltis_economics_testing`

- [ ] **Step 2: Potpisi ugovora**

Run: `cat app/Contracts/{SavingsCalculator,Co2Calculator,ConsumptionConverter}.php app/Contracts/Data/{EconomicsInput,Economics,Co2Result,Consumption}.php`
Expected: potpisi i redosljed polja tačno kao u Interfaces iznad. Svaka razlika: `hc send t151 "tok economics: ugovor se razlikuje od plana: <razlika>"` i stani.

- [ ] **Step 3: Parametri i provjera `NotImplemented`**

Run: `grep -oE "vat_rate|consumption_nt_share|fixed_fee_monthly_le_[0-9_]+kw|oie_free_kwh_month|discount_max_kwh_period|cedis_decision_days|emission_factor_ifi" database/seeders/ParametersSeeder.php | sort -u | wc -l; grep -c "tok: economics" tests/Feature/Foundation/ContainerTest.php; grep -n "tok: economics" tests/Feature/Foundation/ContainerTest.php`
Expected: `9` (različitih ključeva, bez obzira na raspored seedera); `3`; tri reda dataset-a — za `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter`. Ako nešto fali: `hc send t151 "tok economics: <šta fali>"` i nastavi.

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
    - `TARIFFS = ['energy_price_vt' => 0.10, 'energy_price_nt' => 0.05, 'network_fee_vt' => 0.04, 'network_fee_nt' => 0.02, 'network_losses_fee' => 0.01, 'oie_fee' => 0.01, 'oie_free_kwh_month' => 300.0, 'vat_rate' => 0.21]` — sve što ušteda neto mjerenja bez popusta traži
    - `DISCOUNT = ['discount_rate_a' => 0.38, 'discount_rate_b' => 0.215, 'discount_max_kwh_period' => 500.0]`
    - `BILL = ['consumption_nt_share' => 0.3]`
    - `setParameters(array<string, ?float> $values, bool $needsSource = false, string $validFrom = '2026-01-01'): void` — `DB::table('parameters')->updateOrInsert(['key' => $key, 'valid_from' => $validFrom], ['value' => …, 'needs_source' => …, 'valid_to' => null, 'source_label' => 'test'])` za svaki ključ (podrazumijevani `validFrom` prepisuje red iz `ParametersSeeder`-a), zatim `Cache::forget('voltis.parameters')` i `app()->forgetInstance(Parameters::class)` (singleton i keš bi inače vratili stare vrijednosti).
    - `input(float $kwp = 3.9, float $kwhYear = 4994.0, ?array $kwhMonth = null, float $annualConsumptionKwh = 5000.0, bool $hasDiscount = false, ?float $pricePerKwpOverride = null): EconomicsInput` — `null` mjeseci → `SHOWCASE_KWH_MONTH`.
  - `EmissionFactorCo2Calculator::__construct(Parameters $parameters)`; `calculate(float $kwhYear): Co2Result`.

- [ ] **Step 1: Napiši pomoćnik i test koji pada**

`tests/Feature/Economics/Co2CalculatorTest.php`:

```php
use App\Contracts\Co2Calculator;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

it('multiplies yearly production by the IFI factor only', function () {
    $result = app(Co2Calculator::class)->calculate(4994.0);

    expect($result->ifi)->toBe(4145.0)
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
    - `public const PRICE_KEYS = ['energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt', 'network_losses_fee', 'oie_fee'];`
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

    `valid_on` je `Y-m-d`. Ključevi za uštedu, redom: `nt_share_sunday`, šest `PRICE_KEYS`, `oie_free_kwh_month`, `vat_rate`, pa `net_billing_discount` (samo u `net_billing`), pa `discount_rate_a`, `discount_rate_b`, `discount_max_kwh_period` (samo kad `hasDiscount`). `sourceKeys` redom: `param:price_per_kwp` (ili `user` kad postoji `pricePerKwpOverride`), `param:simplified_max_kw`, `param:prosumer_max_kw`, `param:cedis_decision_days`, `param:<svaki ključ za uštedu>`, `voltis`.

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

$savingsKeys = [
    'energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt',
    'network_losses_fee', 'oie_fee', 'oie_free_kwh_month', 'vat_rate',
];

it('prices the showcase system and waits for tariffs', function () use ($savingsKeys) {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->investment)->toBe(3900.0)
        ->and($economics->savingsYear)->toBeNull()
        ->and($economics->paybackYears)->toBeNull()
        ->and($economics->breakdown)->toMatchArray([
            'regime' => 'net_metering',
            'status' => 'awaiting_tariffs',
            'valid_on' => '2027-01-03',
            'unconfirmed' => $savingsKeys,
            'nt_share' => 0.142857,
            'kwh' => ['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 4994.0, 'surplus' => 0.0],
            'discount' => ['applied' => false, 'key' => null, 'rate' => null],
        ])
        ->and($economics->breakdown['items'])->toHaveKeys(['energy', 'network_fee', 'network_losses_fee', 'oie_fee', 'surplus_energy', 'discount', 'vat'])
        ->and($economics->breakdown['items'])->each->toBeNull()
        ->and($economics->breakdown['months'])->toHaveCount(12)
        ->and($economics->breakdown['months'][6])->toBe(['month' => 7, 'kwh' => 620.0, 'savings' => null])
        ->and($economics->sourceKeys)->toBe([
            'param:price_per_kwp', 'param:simplified_max_kw', 'param:prosumer_max_kw', 'param:cedis_decision_days',
            'param:nt_share_sunday', 'param:energy_price_vt', 'param:energy_price_nt', 'param:network_fee_vt',
            'param:network_fee_nt', 'param:network_losses_fee', 'param:oie_fee', 'param:oie_free_kwh_month',
            'param:vat_rate', 'voltis',
        ]);
});

it('hides savings while a parameter with a value still needs a source', function () use ($savingsKeys) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS, needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->savingsYear)->toBeNull()
        ->and($economics->investment)->toBe(3900.0)
        ->and($economics->breakdown['status'])->toBe('awaiting_tariffs')
        ->and($economics->breakdown['unconfirmed'])->toBe($savingsKeys);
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

it('has no savings out of scope', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: 50.01));

    expect($economics->savingsYear)->toBeNull()->and($economics->paybackYears)->toBeNull();
});

it('splits production into self-covered and surplus', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(annualConsumptionKwh: 3000.0));

    expect($economics->breakdown['kwh'])
        ->toBe(['production' => 4994.0, 'consumption' => 3000.0, 'self_covered' => 3000.0, 'surplus' => 1994.0]);
});

it('requires discount and net billing parameters when they apply', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(kwp: 20.0, hasDiscount: true));

    expect($economics->breakdown['status'])->toBe('awaiting_tariffs')
        ->and($economics->breakdown['unconfirmed'])->toBe(['discount_rate_a', 'discount_rate_b', 'discount_max_kwh_period'])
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
]);
```

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/InvestmentAndRegimeTest.php`
Expected: FAIL sa `App\Exceptions\NotImplemented`.

- [ ] **Step 3: Implementiraj `TariffSnapshot` i `NetMeteringSavingsCalculator::calculate()` bez eura**

Redom:
1. Provjera ulaza → `InvalidArgumentException`: `count($kwhMonth) !== 12`, `kwp < 0`, `kwhYear < 0`, `annualConsumptionKwh < 0`, `pricePerKwpOverride !== null && <= 0`.
2. `validOn = CarbonImmutable::now('Europe/Podgorica')->startOfDay()->addDays(cedis_decision_days)` (vrijednost važeća danas; bez vrijednosti → 0 dana); zona iz `config('voltis.timezone')`. Svi ostali parametri u ovoj klasi se čitaju na `validOn`.
3. `investment = round(kwp × (override ?? price_per_kwp), 2)`; `null` kad cijena nema vrijednost.
4. Režim: `kwp ≤ simplified_max_kw` → `net_metering`; `≤ prosumer_max_kw` → `net_billing`; inače `out_of_scope`; prag bez vrijednosti → `regime = null` i taj ključ ide u `unconfirmed`.
5. `TariffSnapshot::read()` nad ključevima za uštedu (Interfaces) na `validOn`; `unconfirmed` = `$snapshot->unconfirmed()`.
6. `status`: `out_of_scope` ako je režim van obima; inače `awaiting_tariffs` ako `unconfirmed` nije prazan ili je režim `null`; inače `complete`.
7. `kwh`: `self_covered = min(kwhYear, consumption)`, `surplus = max(kwhYear − consumption, 0)`, sve na 1 decimalu; `nt_share` = vrijednost `nt_share_sunday`.
8. `discount`: `applied = hasDiscount`; `key`/`rate` = veći od dva popusta kad oba imaju vrijednost (pri jednakim `discount_rate_a`), inače `null`.
9. `months[i] = ['month' => i + 1, 'kwh' => round(kwhMonth[i], 1), 'savings' => null]`; `items` sve `null`; `savingsYear` i `paybackYears` `null` — eure dodaje Task 4.
10. `sourceKeys` tačno kao u Interfaces.

- [ ] **Step 4: Pokreni — PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Economics/TariffSnapshot.php app/Services/Economics/NetMeteringSavingsCalculator.php tests/Feature/Economics/InvestmentAndRegimeTest.php
git commit -m "feat(economics): investment, regime, validity date and parameter confirmation"
```

---

### Task 4: Ušteda u eurima — OIE prag, popust, neto obračun, PDV, mjeseci i rok povrata

**Files:**
- Modify: `app/Services/Economics/NetMeteringSavingsCalculator.php`
- Test: `tests/Feature/Economics/NetMeteringSavingsTest.php`

**Interfaces:**
- Consumes: `TariffSnapshot`, `breakdown` oblik, `validOn` i `status` (Task 3); `EconomicsFixture` (Task 2).
- Produces: kad je `status = complete` — `savingsYear: float`, `items.*: float`, `months[*].savings: float`, `paybackYears: ?float`.

- [ ] **Step 1: Napiši test koji pada**

`tests/Feature/Economics/NetMeteringSavingsTest.php`:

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
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);
});

function savings(mixed ...$input): Economics
{
    return app(SavingsCalculator::class)->calculate(EconomicsFixture::input(...$input));
}

it('values covered production at the full kWh price with VAT', function () {
    $economics = savings();

    expect($economics->savingsYear)->toBe(862.92)
        ->and($economics->paybackYears)->toBe(4.5)
        ->and($economics->breakdown['status'])->toBe('complete')
        ->and($economics->breakdown['unconfirmed'])->toBe([])
        ->and($economics->breakdown['items'])->toBe([
            'energy' => 463.73, 'network_fee' => 185.49, 'network_losses_fee' => 49.94,
            'oie_fee' => 14.0, 'surplus_energy' => 0.0, 'discount' => 0.0, 'vat' => 149.76,
        ]);
});

it('values surplus at the energy price only and skips OIE under 300 kWh a month', function () {
    $economics = savings(annualConsumptionKwh: 3000.0);

    expect($economics->savingsYear)->toBe(732.24)
        ->and($economics->breakdown['items'])->toBe([
            'energy' => 278.57, 'network_fee' => 111.43, 'network_losses_fee' => 30.0,
            'oie_fee' => 0.0, 'surplus_energy' => 185.16, 'discount' => 0.0, 'vat' => 127.08,
        ]);
});

it('treats all production as surplus when consumption is zero', function () {
    $economics = savings(annualConsumptionKwh: 0.0);

    expect($economics->savingsYear)->toBe(561.11)
        ->and($economics->breakdown['items']['network_fee'])->toBe(0.0)
        ->and($economics->breakdown['items']['surplus_energy'])->toBe(463.73);
});

it('saves the OIE fee only on kWh above the free monthly amount', function () {
    expect(savings(kwhYear: 1000.0)->breakdown['items']['oie_fee'])->toBe(10.0)
        ->and(savings()->breakdown['items']['oie_fee'])->toBe(14.0);
});

it('bills one seventh of production at the lower tariff', function (array $prices, float $expected) {
    EconomicsFixture::setParameters([
        ...array_fill_keys(TariffSnapshot::PRICE_KEYS, 0.0), 'vat_rate' => 0.0, ...$prices,
    ]);

    expect(savings(kwp: 5.0, kwhYear: 7000.0, annualConsumptionKwh: 7000.0)->savingsYear)->toBe($expected);
})->with([
    'only the higher tariff' => [['energy_price_vt' => 0.10], 600.0],
    'only the lower tariff' => [['energy_price_nt' => 0.07], 70.0],
]);

it('applies the larger discount to energy up to 500 kWh a month', function (float $consumption, float $discount, float $savingsYear) {
    EconomicsFixture::setParameters(EconomicsFixture::DISCOUNT);

    $economics = savings(annualConsumptionKwh: $consumption, hasDiscount: true);

    expect($economics->breakdown['items']['discount'])->toBe($discount)
        ->and($economics->savingsYear)->toBe($savingsYear)
        ->and($economics->breakdown['discount'])->toBe(['applied' => true, 'key' => 'discount_rate_a', 'rate' => 0.38]);
})->with([
    'whole covered energy inside the band' => [5000.0, -176.22, 649.7],
    'consumption above 500 kWh a month' => [9000.0, -70.36, 821.28],
]);

it('values net billing surplus below the energy price', function () {
    $economics = savings(kwp: 20.0, kwhYear: 26000.0, annualConsumptionKwh: 10000.0);

    expect($economics->breakdown['regime'])->toBe('net_billing')
        ->and($economics->breakdown['items']['surplus_energy'])->toBe(1411.43)
        ->and($economics->savingsYear)->toBe(3479.27);
});

it('uses prices valid when the system starts working', function (string $today, string $validOn, float $energy) {
    EconomicsFixture::setParameters(['energy_price_vt' => 0.10]);
    EconomicsFixture::setParameters(['energy_price_vt' => 0.20], validFrom: '2027-01-01');
    $this->travelTo(CarbonImmutable::parse($today, 'Europe/Podgorica'));

    $economics = savings();

    expect($economics->breakdown['valid_on'])->toBe($validOn)
        ->and($economics->breakdown['items']['energy'])->toBe($energy);
})->with([
    'assessed in December 2026' => ['2026-12-04 10:45', '2027-01-03', 891.79],
    'assessed in November 2026' => ['2026-11-01 10:00', '2026-12-01', 463.73],
]);

it('spreads yearly savings over months by production share', function () {
    $months = savings()->breakdown['months'];

    expect($months[0]['savings'])->toBe(42.52)
        ->and($months[6]['savings'])->toBe(107.15)
        ->and(array_sum(array_column($months, 'savings')))->toEqualWithDelta(862.92, 0.05);
});

it('has no payback without savings', function () {
    $economics = savings(kwhYear: 0.0, kwhMonth: array_fill(0, 12, 0.0));

    expect($economics->savingsYear)->toBe(0.0)
        ->and($economics->paybackYears)->toBeNull()
        ->and(array_column($economics->breakdown['months'], 'savings'))->toBe(array_fill(0, 12, 0.0));
});
```

Pomoćne funkcije `savings()` (ovdje) i `annualKwh()` (Task 5) moraju imati različita imena — Pest učitava sve test fajlove u isti proces.

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/NetMeteringSavingsTest.php`
Expected: FAIL (`savingsYear` je `null`).

- [ ] **Step 3: Dopuni `calculate()` eurima kad je `status = complete`**

Oznake: `P = kwhYear`, `C = annualConsumptionKwh`, `covered = self_covered`, `surplus` (nezaokruženi, Task 3); `s = nt_share_sunday`; `F = oie_free_kwh_month`; `D = discount_max_kwh_period`; `nb = net_billing_discount` u `net_billing`, inače 0; `rate` = izabrani popust kad `hasDiscount`, inače 0.

```text
e   = (1 − s) × energy_price_vt + s × energy_price_nt        // energija po kWh (1/7 po nižoj)
n   = (1 − s) × network_fee_vt  + s × network_fee_nt
C_m = C / 12                                                // mjesečna potrošnja prije
N_m = (C − covered) / 12                                    // mjesečna potrošnja poslije

energy             = covered × e
network_fee        = covered × n
network_losses_fee = covered × network_losses_fee
oie_fee            = 12 × max(0, C_m − max(N_m, F)) × oie_fee
surplus_energy     = surplus × e × (1 − nb)
discount           = −12 × max(0, min(C_m, D) − min(N_m, D)) × e × rate     // 0 bez popusta
net                = zbir šest stavki (nezaokružen)
vat                = net × vat_rate
savings_year       = round(net + vat, 2)
months[i].savings  = round((net + vat) × kwhMonth[i] / Σ kwhMonth, 2)       // Σ = 0 → 0.0
payback_years      = round(investment / savings_year, 1)                    // null kad investment null ili savings_year ≤ 0
```

`items` su stavke zaokružene na 2 decimale (bez PDV-a) plus `vat`. Kad `status ≠ complete`, ponašanje iz Task 3 ostaje.

- [ ] **Step 4: Pokreni — PASS**

Run: `php artisan test --compact tests/Feature/Economics/`
Expected: PASS (i testovi iz Task 2 i 3).

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Economics/NetMeteringSavingsCalculator.php tests/Feature/Economics/NetMeteringSavingsTest.php
git commit -m "feat(economics): savings with VAT, OIE threshold, discount band, net billing and payback"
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

`tests/Feature/Economics/ConsumptionConverterTest.php`:

```php
use App\Contracts\ConsumptionConverter;
use App\Contracts\Data\Consumption;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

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

it('cannot convert a bill before tariffs have values', function () {
    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBeNull();
});

it('converts a monthly bill with VAT, the fixed fee of the connection tier and the OIE threshold', function (float $bill, float $connectionKw, float $expected) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS + EconomicsFixture::BILL);

    expect(annualKwh(new Consumption('bill_monthly_eur', $bill, null), $connectionKw))->toBe($expected);
})->with([
    'above 300 kWh a month, tier up to 16 kW' => [50.0, 11.0, 3707.0],
    'above 300 kWh a month, tier up to 8 kW' => [50.0, 8.0, 3766.7],
    'below 300 kWh a month' => [20.0, 11.0, 1408.9],
    'bill smaller than VAT and the fixed fee' => [1.0, 11.0, 0.0],
]);

it('converts with tariffs that still need a source', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS + EconomicsFixture::BILL, needsSource: true);

    expect(annualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBe(3707.0);
});

it('cannot convert a bill for a connection above every tier', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS + EconomicsFixture::BILL);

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

Sve vrijednosti važe danas (`Parameters::get($key)` bez datuma).
- `kwh_year`: `value` mora postojati i biti ≥ 0 → `round(value, 1)`; ne čita parametre.
- `kwh_monthly`: `values` tačno 12 brojeva, svaki ≥ 0 (bez `null`) → `round(Σ, 1)`; ne čita parametre.
- `bill_monthly_eur`: `value` ≥ 0. `TariffSnapshot::read()` nad `[...PRICE_KEYS, 'oie_free_kwh_month', 'vat_rate', 'consumption_nt_share']`; `withoutValue()` nije prazan → `null` (ugovor: `null` dok tarife nemaju vrijednost; `needs_source` ovdje ne blokira). Stepen: iz `Parameters::all()` uzmi ključeve koji odgovaraju `/^fixed_fee_monthly_le_(\d+)(?:_(\d+))?kw$/` (granica `34_5` = 34,5), izaberi najmanju granicu ≥ `$connectionKw`; nema je ili je vrijednost `null` → `null`. Zatim, uz `q = consumption_nt_share`, `F = oie_free_kwh_month`:

  ```text
  net_bill = value / (1 + vat_rate) − fixed_fee
  base     = (1 − q)(energy_price_vt + network_fee_vt) + q(energy_price_nt + network_fee_nt) + network_losses_fee
  E        = net_bill ≤ 0         → 0
             net_bill ≤ F × base  → net_bill / base
             inače                → (net_bill + F × oie_fee) / (base + oie_fee)
  result   = round(E × 12, 1)                       // base ≤ 0 → null
  ```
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
