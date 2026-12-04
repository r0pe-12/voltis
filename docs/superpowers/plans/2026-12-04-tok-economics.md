# Tok `economics` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Popuniti tri ugovora Faze A — `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter` — tako da procjena (`pvgis-assess`) dobije investiciju, godišnju uštedu po tarifama i neto mjerenju, rok povrata, CO₂ i godišnju potrošnju iz unosa korisnika, bez ijedne tarife u kodu.

**Architecture:** Tri klase u `app/Services/Economics/` čitaju sve brojeve preko `App\Support\Parameters`. Mala vrijednosna klasa `TariffSnapshot` čita grupu ključeva odjednom i kaže koji nemaju vrijednost ili čekaju izvor; ušteda u eurima se računa samo kad su sve korišćene tarife potvrđene, inače je `null` (a investicija i raspodjela kWh se i dalje vraćaju). Testovi su Feature testovi (čitaju tabelu `parameters`) u `tests/Feature/Economics/`.

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, PostgreSQL (tabela `parameters`), Larastan nivo 7.

**Spec:** `docs/SPEC.md` §7 (R4, R5, R8), §8, §16, §20; `docs/superpowers/specs/2026-12-04-voltis-design.md` §6.2 (`economics` u odgovoru), §10, §12.2, §13; plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 5 (`Parameters`), Task 6 (ključevi parametara), Task 7 (ugovori); `docs/design/data/real-data.json` (`pvgis`, `example_inputs`, `economics`).

## Zahtjev za izmjenu ugovora

Orkestrator odlučuje prije pokretanja toka. Plan ispod pretpostavlja da su sva tri prihvaćena; posljedica odbijanja je navedena uz svaki.

1. **`tests/Feature/Foundation/ContainerTest.php` (blokira završnu provjeru svih tokova).** Faza A Task 7 Step 1 traži da „poziv bilo koje metode prazne implementacije baca `NotImplemented`". Čim tok popuni klasu, taj test pada, a tok ne smije mijenjati `tests/Feature/Foundation/`. Minimalno: provjeru `NotImplemented` napisati kao dataset sa po jednim redom po interfejsu i dozvoliti toku da u posljednjem zadatku obriše svoje redove (isto kao skidanje `->skip('tok: …')`). Za ovaj tok: `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter`. Ako se odbije: Task 6 Step 3 javlja pad orkestratoru umjesto brisanja redova.
2. **Tri nova parametra u `ParametersSeeder` (blokira `bill_monthly_eur`).** Račun u eurima sadrži PDV i fiksni mjesečni dio, a potrošnja ide po nižoj tarifi i noću (23–07 h), pa `nt_share_sunday` (udio *proizvodnje*) za nju ne važi. Bez ovih ključeva konverzija računa u kWh bi morala izmisliti vrijednosti. Dodati, `valid_from = 2026-01-01`, `value = null`, `needs_source = true`:

   | key | unit | source_label |
   |---|---|---|
   | `vat_rate` | fraction | PDV na račun za struju (potvrditi) |
   | `consumption_nt_share` | fraction | udio potrošnje po nižoj tarifi (potvrditi) |
   | `fixed_fee_monthly` | EUR/month | fiksni mjesečni dio računa EPCG (potvrditi) |

   Ako se odbije: `toAnnualKwh` za `bill_monthly_eur` u aplikaciji baca `MissingParameter` (testovi ovog toka sami upisuju ključeve, pa prolaze).
3. **Oblik `Economics::$breakdown` (integracija sa `pvgis-assess` i `assess-ui`).** Dizajn spec §6.2 ostavlja `economics.breakdown` neodređen, pa `resources/js/fixtures/assess.json`, TS tip u `types/contracts.ts` i ovaj tok mogu da se razminu. Minimalno: Faza A koristi oblik iz Task 3 (Interfaces) ovog plana; `pvgis-assess` ga prenosi 1:1. Primjer za krov 2090/144 (tarife nepotvrđene, 5.000 kWh/god):

   ```json
   {
     "regime": "net_metering",
     "status": "awaiting_tariffs",
     "unconfirmed": ["energy_price_vt", "energy_price_nt", "network_fee_vt", "network_fee_nt", "network_losses_fee", "oie_fee"],
     "nt_share": 0.142857,
     "kwh": { "production": 4994, "consumption": 5000, "self_covered": 4994, "surplus": 0 },
     "items": { "energy": null, "network_fee": null, "network_losses_fee": null, "oie_fee": null, "surplus_energy": null, "discount": null },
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

   Ako se odbije: tok ostaje kako je planiran, a `pvgis-assess` mora prevesti ovaj oblik u ono što Faza A zaključa.

**Odluke koje ovaj plan donosi (ugovor ih ne određuje; tim ih može promijeniti prije pokretanja):**
- `has_discount = true` → koristi se **veći** od `discount_rate_a` / `discount_rate_b` (manja ušteda, duži povrat; ugovor ima samo `bool`, a SPEC §20.4 je otvoreno) i primjenjuje se na sve stavke („ušteda po cijeni sa popustom", R8).
- Režim se izvodi iz `kwp` i pragova `simplified_max_kw` / `prosumer_max_kw` (`EconomicsInput` nema režim). Neto obračun (R5): višak × cijena energije × (1 − `net_billing_discount`); ostalo kao neto mjerenje.
- Mjesečna ušteda = godišnja × udio mjeseca u zbiru `kwhMonth` (obračun je godišnji, poravnanje 1. aprila).
- `bill_monthly_eur` ne uračunava popust (`Consumption` ga nema).

## Global Constraints

- Tok mijenja **samo** `app/Services/Economics/` i `tests/Feature/Economics/` (izuzetak: Task 6 Step 2–3, skidanje sopstvenih `skip`/redova po pravilu 6 README-a).
- „Nema konstanti u kodu" (SPEC §0.4): svaka cijena, tarifa, udio, prag i faktor se čita preko `App\Support\Parameters`; u kodu stoje samo imena ključeva.
- Parametar sa `value = null` nikad ne obara računicu — rezultat je `null` do UI-ja; nepostojeći ključ baca `MissingParameter` (ponašanje `Parameters::get`, Faza A Task 5).
- „Ušteda u eurima se ne prikazuje dok tarife imaju `needs_source=true`" (dizajn spec §12.2, §6.2): `savingsYear` i `paybackYears` su `null` dok bilo koji korišćeni tarifni ključ ima `value = null` ili `needs_source = true`. Investicija se vraća i kad `price_per_kwp` ima `needs_source = true` (UI je označi „nepotvrđeno").
- Zaokruživanje: EUR na 2 decimale, kWh na 1, godine na 1, kg CO₂ na 0 (cijeli broj, kao `real-data.json`).
- Servisi ne vraćaju tekst za korisnike — samo kodove (`status`, `regime`, ključevi parametara); UI ih prevodi.
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` je globalno u `tests/Pest.php`).
- PHP: vitičaste zagrade uvijek, promocija svojstava u konstruktoru, eksplicitni povratni tipovi, PHPDoc array shape-ovi (Larastan nivo 7), `vendor/bin/pint --dirty --format agent` prije svakog commita.

## Review Focus

1. **Tarifa ima broj, ali `needs_source = true`** — korisnik ne smije vidjeti uštedu u eurima dok tim ne potvrdi izvor; investicija se ipak prikazuje. → test u Task 3.
2. **Proizvodnja veća od potrošnje, ili potrošnja 0** — višak vrijedi samo cijenu energije, bez mrežarine, gubitaka i naknade za OIE. → testovi u Task 4.
3. **Snaga tačno na granici 16 kW ili 50 kW** — 16,00 je neto mjerenje, 16,01 neto obračun, 50,00 neto obračun, 50,01 van obima (ušteda `null`). → test u Task 3.
4. **Godišnja proizvodnja 0 i mjesečni zbir PVGIS-a ≠ godišnji (4.993 naspram 4.994)** — rok povrata `null` bez dijeljenja nulom; mjesečne uštede se sabiraju u godišnju (± 0,05 €). → testovi u Task 4.
5. **Mjesečni račun manji od PDV-a i fiksnog dijela, ili 11 umjesto 12 mjeseci** — potrošnja 0 kWh (nikad negativna); nepotpun unos baca `InvalidArgumentException`, ne tihi pogrešan zbir. → testovi u Task 5.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera)

**Interfaces:**
- Consumes (Faza A, mora postojati tačno ovako):
  - `App\Contracts\SavingsCalculator::calculate(EconomicsInput $in): Economics`
  - `App\Contracts\Co2Calculator::calculate(float $kwhYear): Co2Result`
  - `App\Contracts\ConsumptionConverter::toAnnualKwh(Consumption $c): ?float`
  - `App\Contracts\Data\EconomicsInput(float $kwp, float $kwhYear, array $kwhMonth, float $annualConsumptionKwh, bool $hasDiscount, ?float $pricePerKwpOverride)`
  - `App\Contracts\Data\Economics(?float $investment, ?float $savingsYear, ?float $paybackYears, array $breakdown, array $sourceKeys)`
  - `App\Contracts\Data\Co2Result(?float $ifi, ?float $gridLow, ?float $gridHigh)`
  - `App\Contracts\Data\Consumption(string $kind, ?float $value, ?array $values)` — `kind`: `kwh_year`|`bill_monthly_eur`|`kwh_monthly`
  - `App\Support\Parameters::get(string $key, ?CarbonInterface $at = null): ParameterValue` (singleton, keš ključ `voltis.parameters`); `ParameterValue->value: ?float`, `->needsSource: bool`
  - Vezivanje u `VoltisServiceProvider`: ugovori → `App\Services\Economics\{NetMeteringSavingsCalculator, EmissionFactorCo2Calculator, TariffConsumptionConverter}`
  - `Database\Seeders\ParametersSeeder` sa ključevima iz Faze A Task 6

- [ ] **Step 1: Grana, tag i baze**

Run: `git branch --show-current && git merge-base --is-ancestor faza-a HEAD && echo faza-a-ok && grep DB_DATABASE .env .env.testing`
Expected: `stream/economics`, `faza-a-ok`, `.env:DB_DATABASE=voltis_economics`, `.env.testing:DB_DATABASE=voltis_economics_testing`

- [ ] **Step 2: Potpisi ugovora**

Run: `cat app/Contracts/{SavingsCalculator,Co2Calculator,ConsumptionConverter}.php app/Contracts/Data/{EconomicsInput,Economics,Co2Result,Consumption}.php`
Expected: potpisi i redosljed polja tačno kao u Interfaces iznad. Ako se razlikuju: `hc send t151 "tok economics: ugovor se razlikuje od plana: <razlika>"` i stani.

- [ ] **Step 3: Stanje zahtjeva za izmjenu ugovora**

Run: `grep -n -E "vat_rate|consumption_nt_share|fixed_fee_monthly" database/seeders/ParametersSeeder.php; grep -n "NotImplemented" tests/Feature/Foundation/ContainerTest.php; grep -n '"breakdown"' resources/js/fixtures/assess.json`
Expected: tri ključa u seederu; `NotImplemented` provjera kao dataset po interfejsu; `breakdown` u obliku iz Zahtjeva 3. Za svaki zahtjev koji nije primijenjen pošalji jednu poruku `hc send t151 "tok economics: zahtjev <n> nije primijenjen, nastavljam po planu"` i nastavi.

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
  - `Tests\Feature\Economics\EconomicsFixture` (final, samo statičko):
    - `SHOWCASE_KWH_MONTH = [246.0, 273.0, 409.0, 468.0, 533.0, 569.0, 620.0, 578.0, 460.0, 374.0, 244.0, 219.0]` (`real-data.json` → `pvgis.kwh_month`)
    - `TARIFFS = ['energy_price_vt' => 0.10, 'energy_price_nt' => 0.05, 'network_fee_vt' => 0.04, 'network_fee_nt' => 0.02, 'network_losses_fee' => 0.01, 'oie_fee' => 0.01]` — izmišljene, **samo za testove**
    - `BILL = ['vat_rate' => 0.21, 'consumption_nt_share' => 0.3, 'fixed_fee_monthly' => 2.0]` — izmišljene, samo za testove
    - `setParameters(array<string, ?float> $values, bool $needsSource = false): void` — `DB::table('parameters')->updateOrInsert(['key' => $key, 'valid_from' => '2026-01-01'], ['value' => …, 'needs_source' => …, 'source_label' => 'test'])` za svaki ključ, zatim `Cache::forget('voltis.parameters')` i `app()->forgetInstance(Parameters::class)` (singleton i keš bi inače vratili stare vrijednosti).
    - `input(float $kwp = 3.9, float $kwhYear = 4994.0, ?array $kwhMonth = null, float $annualConsumptionKwh = 5000.0, bool $hasDiscount = false, ?float $pricePerKwpOverride = null): EconomicsInput` — `null` mjeseci → `SHOWCASE_KWH_MONTH`.
  - `EmissionFactorCo2Calculator::__construct(Parameters $parameters)`; `calculate(float $kwhYear): Co2Result`.

- [ ] **Step 1: Napiši pomoćnik i test koji pada**

`tests/Feature/Economics/Co2CalculatorTest.php`:

```php
use App\Contracts\Co2Calculator;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

it('multiplies yearly production by every emission factor', function () {
    $result = app(Co2Calculator::class)->calculate(4994.0);

    expect($result->ifi)->toBe(4145.0)
        ->and($result->gridLow)->toBe(1298.0)
        ->and($result->gridHigh)->toBe(1798.0);
});

it('returns null for a factor without a value', function () {
    EconomicsFixture::setParameters(['emission_factor_grid_high' => null], needsSource: true);

    $result = app(Co2Calculator::class)->calculate(4994.0);

    expect($result->gridHigh)->toBeNull()->and($result->ifi)->toBe(4145.0);
});

it('gives zero for zero production', function () {
    $result = app(Co2Calculator::class)->calculate(0.0);

    expect([$result->ifi, $result->gridLow, $result->gridHigh])->toBe([0.0, 0.0, 0.0]);
});

it('rejects negative production', function () {
    expect(fn () => app(Co2Calculator::class)->calculate(-1.0))->toThrow(InvalidArgumentException::class);
});
```

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/Co2CalculatorTest.php`
Expected: FAIL sa `App\Exceptions\NotImplemented`.

- [ ] **Step 3: Implementiraj `EmissionFactorCo2Calculator::calculate(float $kwhYear): Co2Result`**

Ključevi `emission_factor_ifi`, `emission_factor_grid_low`, `emission_factor_grid_high`; svaki rezultat `round($kwhYear * $factor)` kao float, `null` kad faktor nema vrijednost; `$kwhYear < 0` → `InvalidArgumentException`.

- [ ] **Step 4: Pokreni — PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add tests/Feature/Economics/EconomicsFixture.php tests/Feature/Economics/Co2CalculatorTest.php app/Services/Economics/EmissionFactorCo2Calculator.php
git commit -m "feat(economics): CO2 from emission factor parameters"
```

---

### Task 3: Investicija, režim, potvrđenost tarifa i raspodjela kWh

**Files:**
- Create: `app/Services/Economics/TariffSnapshot.php` (`php artisan make:class Services/Economics/TariffSnapshot --no-interaction`)
- Modify: `app/Services/Economics/NetMeteringSavingsCalculator.php`
- Test: `tests/Feature/Economics/InvestmentAndRegimeTest.php`

**Interfaces:**
- Consumes: `EconomicsFixture` (Task 2), `Parameters::get()`.
- Produces:
  - `App\Services\Economics\TariffSnapshot` (`final readonly`):
    - `public const PRICE_KEYS = ['energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt', 'network_losses_fee', 'oie_fee'];`
    - `public static function read(Parameters $parameters, array $keys): self` — `list<string> $keys`; svaki preko `$parameters->get()` (nepoznat → `MissingParameter`).
    - `public function value(string $key): ?float`
    - `public function unconfirmed(): array` — `list<string>` ključeva sa `value === null` ili `needsSource`, redom kao u `$keys`.
    - `public function withoutValue(): array` — `list<string>` ključeva sa `value === null`.
  - `NetMeteringSavingsCalculator::__construct(Parameters $parameters)`; `calculate(EconomicsInput $in): Economics`, gdje je `breakdown`:

    ```php
    /** @return array{
     *   regime: 'net_metering'|'net_billing'|'out_of_scope'|null,
     *   status: 'complete'|'awaiting_tariffs'|'out_of_scope',
     *   unconfirmed: list<string>,
     *   nt_share: ?float,
     *   kwh: array{production: float, consumption: float, self_covered: float, surplus: float},
     *   items: array{energy: ?float, network_fee: ?float, network_losses_fee: ?float, oie_fee: ?float, surplus_energy: ?float, discount: ?float},
     *   discount: array{applied: bool, key: ?string, rate: ?float},
     *   months: list<array{month: int, kwh: float, savings: ?float}>
     * } */
    ```

    i `sourceKeys` redom: `param:price_per_kwp` (ili `user` kad postoji `pricePerKwpOverride`), `param:simplified_max_kw`, `param:prosumer_max_kw`, `param:nt_share_sunday`, šest `param:<PRICE_KEYS>`, pa `param:net_billing_discount` (samo u `net_billing`), pa `param:discount_rate_a`, `param:discount_rate_b` (samo kad `hasDiscount`), pa `voltis`.

- [ ] **Step 1: Napiši test koji pada**

`tests/Feature/Economics/InvestmentAndRegimeTest.php`:

```php
use App\Contracts\Data\EconomicsInput;
use App\Contracts\SavingsCalculator;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

$priceKeys = ['energy_price_vt', 'energy_price_nt', 'network_fee_vt', 'network_fee_nt', 'network_losses_fee', 'oie_fee'];

it('prices the showcase system and waits for tariffs', function () use ($priceKeys) {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->investment)->toBe(3900.0)
        ->and($economics->savingsYear)->toBeNull()
        ->and($economics->paybackYears)->toBeNull()
        ->and($economics->breakdown)->toMatchArray([
            'regime' => 'net_metering',
            'status' => 'awaiting_tariffs',
            'unconfirmed' => $priceKeys,
            'nt_share' => 0.142857,
            'kwh' => ['production' => 4994.0, 'consumption' => 5000.0, 'self_covered' => 4994.0, 'surplus' => 0.0],
            'discount' => ['applied' => false, 'key' => null, 'rate' => null],
        ])
        ->and($economics->breakdown['items'])->each->toBeNull()
        ->and($economics->breakdown['months'])->toHaveCount(12)
        ->and($economics->breakdown['months'][6])->toBe(['month' => 7, 'kwh' => 620.0, 'savings' => null])
        ->and($economics->sourceKeys)->toBe([
            'param:price_per_kwp', 'param:simplified_max_kw', 'param:prosumer_max_kw', 'param:nt_share_sunday',
            'param:energy_price_vt', 'param:energy_price_nt', 'param:network_fee_vt', 'param:network_fee_nt',
            'param:network_losses_fee', 'param:oie_fee', 'voltis',
        ]);
});

it('hides savings while a tariff with a value still needs a source', function () use ($priceKeys) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS, needsSource: true);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->savingsYear)->toBeNull()
        ->and($economics->investment)->toBe(3900.0)
        ->and($economics->breakdown['status'])->toBe('awaiting_tariffs')
        ->and($economics->breakdown['unconfirmed'])->toBe($priceKeys);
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
        ->and($economics->breakdown['unconfirmed'])->toBe(['discount_rate_a', 'discount_rate_b'])
        ->and(array_slice($economics->sourceKeys, -4))
        ->toBe(['param:net_billing_discount', 'param:discount_rate_a', 'param:discount_rate_b', 'voltis']);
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
2. `investment = round(kwp × (override ?? price_per_kwp), 2)`; `null` kad cijena nema vrijednost.
3. Režim: `kwp ≤ simplified_max_kw` → `net_metering`; `≤ prosumer_max_kw` → `net_billing`; inače `out_of_scope`; prag bez vrijednosti → `regime = null` i taj ključ ide u `unconfirmed`.
4. `TariffSnapshot::read()` nad `['nt_share_sunday', ...PRICE_KEYS]` + `net_billing_discount` (u `net_billing`) + `discount_rate_a`, `discount_rate_b` (kad `hasDiscount`); `unconfirmed` = `$snapshot->unconfirmed()`.
5. `status`: `out_of_scope` ako je režim van obima; inače `awaiting_tariffs` ako `unconfirmed` nije prazan ili je režim `null`; inače `complete`.
6. `kwh`: `self_covered = min(kwhYear, consumption)`, `surplus = max(kwhYear − consumption, 0)`, sve na 1 decimalu; `nt_share` = vrijednost `nt_share_sunday`.
7. `discount`: `applied = hasDiscount`; `key`/`rate` = veći od dva popusta kad oba imaju vrijednost (pri jednakim `discount_rate_a`), inače `null`.
8. `months[i] = ['month' => i + 1, 'kwh' => round(kwhMonth[i], 1), 'savings' => null]`; `items` sve `null`; `savingsYear` i `paybackYears` `null` — eure dodaje Task 4.
9. `sourceKeys` tačno kao u Interfaces.

- [ ] **Step 4: Pokreni — PASS** (ista komanda)

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Economics/TariffSnapshot.php app/Services/Economics/NetMeteringSavingsCalculator.php tests/Feature/Economics/InvestmentAndRegimeTest.php
git commit -m "feat(economics): investment, regime and tariff confirmation"
```

---

### Task 4: Ušteda u eurima, popust, neto obračun, mjeseci i rok povrata

**Files:**
- Modify: `app/Services/Economics/NetMeteringSavingsCalculator.php`
- Test: `tests/Feature/Economics/NetMeteringSavingsTest.php`

**Interfaces:**
- Consumes: `TariffSnapshot`, `breakdown` oblik i `status` (Task 3); `EconomicsFixture` (Task 2).
- Produces: kad je `status = complete` — `savingsYear: float`, `items.*: float`, `months[*].savings: float`, `paybackYears: ?float`.

- [ ] **Step 1: Napiši test koji pada**

`tests/Feature/Economics/NetMeteringSavingsTest.php`:

```php
use App\Contracts\SavingsCalculator;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(function () {
    $this->seed(ParametersSeeder::class);
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS);
});

it('values covered production at the full kWh price', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input());

    expect($economics->savingsYear)->toBe(749.1)
        ->and($economics->paybackYears)->toBe(5.2)
        ->and($economics->breakdown['status'])->toBe('complete')
        ->and($economics->breakdown['unconfirmed'])->toBe([])
        ->and($economics->breakdown['items'])->toBe([
            'energy' => 463.73, 'network_fee' => 185.49, 'network_losses_fee' => 49.94,
            'oie_fee' => 49.94, 'surplus_energy' => 0.0, 'discount' => 0.0,
        ]);
});

it('values surplus at the energy price only', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(annualConsumptionKwh: 3000.0));

    expect($economics->savingsYear)->toBe(635.16)
        ->and($economics->breakdown['items'])->toBe([
            'energy' => 278.57, 'network_fee' => 111.43, 'network_losses_fee' => 30.0,
            'oie_fee' => 30.0, 'surplus_energy' => 185.16, 'discount' => 0.0,
        ]);
});

it('treats all production as surplus when consumption is zero', function () {
    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(annualConsumptionKwh: 0.0));

    expect($economics->savingsYear)->toBe(463.73)
        ->and($economics->breakdown['items']['network_fee'])->toBe(0.0)
        ->and($economics->breakdown['items']['surplus_energy'])->toBe(463.73);
});

it('bills one seventh of production at the lower tariff', function (array $prices, float $expected) {
    EconomicsFixture::setParameters([...array_fill_keys(array_keys(EconomicsFixture::TARIFFS), 0.0), ...$prices]);

    $economics = app(SavingsCalculator::class)->calculate(
        EconomicsFixture::input(kwp: 5.0, kwhYear: 7000.0, annualConsumptionKwh: 7000.0),
    );

    expect($economics->savingsYear)->toBe($expected);
})->with([
    'only the higher tariff' => [['energy_price_vt' => 0.10], 600.0],
    'only the lower tariff' => [['energy_price_nt' => 0.07], 70.0],
]);

it('applies the larger discount when the customer has one', function () {
    EconomicsFixture::setParameters(['discount_rate_a' => 0.38, 'discount_rate_b' => 0.215]);

    $economics = app(SavingsCalculator::class)->calculate(EconomicsFixture::input(hasDiscount: true));

    expect($economics->savingsYear)->toBe(464.44)
        ->and($economics->breakdown['items']['discount'])->toBe(-284.66)
        ->and($economics->breakdown['discount'])->toBe(['applied' => true, 'key' => 'discount_rate_a', 'rate' => 0.38])
        ->and($economics->paybackYears)->toBe(8.4);
});

it('values net billing surplus below the energy price', function () {
    $economics = app(SavingsCalculator::class)->calculate(
        EconomicsFixture::input(kwp: 20.0, kwhYear: 26000.0, annualConsumptionKwh: 10000.0),
    );

    expect($economics->breakdown['regime'])->toBe('net_billing')
        ->and($economics->breakdown['items']['surplus_energy'])->toBe(1411.43)
        ->and($economics->savingsYear)->toBe(2911.43);
});

it('spreads yearly savings over months by production share', function () {
    $months = app(SavingsCalculator::class)->calculate(EconomicsFixture::input())->breakdown['months'];

    expect($months[0]['savings'])->toBe(36.91)
        ->and($months[6]['savings'])->toBe(93.02)
        ->and(array_sum(array_column($months, 'savings')))->toEqualWithDelta(749.1, 0.05);
});

it('has no payback without savings', function () {
    $economics = app(SavingsCalculator::class)->calculate(
        EconomicsFixture::input(kwhYear: 0.0, kwhMonth: array_fill(0, 12, 0.0)),
    );

    expect($economics->savingsYear)->toBe(0.0)
        ->and($economics->paybackYears)->toBeNull()
        ->and(array_column($economics->breakdown['months'], 'savings'))->toBe(array_fill(0, 12, 0.0));
});
```

- [ ] **Step 2: Pokreni — FAIL**

Run: `php artisan test --compact tests/Feature/Economics/NetMeteringSavingsTest.php`
Expected: FAIL (`savingsYear` je `null`).

- [ ] **Step 3: Dopuni `calculate()` eurima kad je `status = complete`**

`s` = `nt_share_sunday`, `nb` = `net_billing_discount` u `net_billing` (inače 0), `rate` = izabrani popust kad `hasDiscount` (inače 0):

```text
covered_vt = self_covered × (1 − s)        covered_nt = self_covered × s
surplus_vt = surplus × (1 − s)             surplus_nt = surplus × s
energy             = covered_vt × energy_price_vt + covered_nt × energy_price_nt
network_fee        = covered_vt × network_fee_vt  + covered_nt × network_fee_nt
network_losses_fee = self_covered × network_losses_fee
oie_fee            = self_covered × oie_fee
surplus_energy     = (surplus_vt × energy_price_vt + surplus_nt × energy_price_nt) × (1 − nb)
gross              = zbir pet stavki (nezaokružen)
discount           = −gross × rate
savings_year       = round(gross + discount, 2)
months[i].savings  = round((gross + discount) × kwhMonth[i] / Σ kwhMonth, 2)   // Σ = 0 → 0.0
payback_years      = round(investment / savings_year, 1)   // null kad investment null ili savings_year ≤ 0
```

`self_covered` i `surplus` se uzimaju nezaokruženi; svaka stavka se zaokružuje na 2 decimale tek za `items`. Kad `status ≠ complete`, ponašanje iz Task 3 ostaje.

- [ ] **Step 4: Pokreni — PASS**

Run: `php artisan test --compact tests/Feature/Economics/`
Expected: PASS (i testovi iz Task 2 i 3).

- [ ] **Step 5: Commit**

```bash
vendor/bin/pint --dirty --format agent
git add app/Services/Economics/NetMeteringSavingsCalculator.php tests/Feature/Economics/NetMeteringSavingsTest.php
git commit -m "feat(economics): net metering savings, discount, net billing and payback"
```

---

### Task 5: Godišnja potrošnja iz unosa korisnika

**Files:**
- Modify: `app/Services/Economics/TariffConsumptionConverter.php`
- Test: `tests/Feature/Economics/ConsumptionConverterTest.php`

**Interfaces:**
- Consumes: `TariffSnapshot::read()`, `TariffSnapshot::PRICE_KEYS`, `->withoutValue()`, `->value()` (Task 3); `EconomicsFixture` (Task 2).
- Produces: `TariffConsumptionConverter::__construct(Parameters $parameters)`; `toAnnualKwh(Consumption $c): ?float`.

- [ ] **Step 1: Napiši test koji pada**

`tests/Feature/Economics/ConsumptionConverterTest.php`:

```php
use App\Contracts\ConsumptionConverter;
use App\Contracts\Data\Consumption;
use Database\Seeders\ParametersSeeder;
use Tests\Feature\Economics\EconomicsFixture;

beforeEach(fn () => $this->seed(ParametersSeeder::class));

it('passes yearly kWh through without reading tariffs', function () {
    expect(app(ConsumptionConverter::class)->toAnnualKwh(new Consumption('kwh_year', 5000.0, null)))->toBe(5000.0);
});

it('sums twelve monthly readings', function () {
    expect(app(ConsumptionConverter::class)->toAnnualKwh(new Consumption('kwh_monthly', null, array_fill(0, 12, 400.0))))
        ->toBe(4800.0);
});

it('cannot convert a bill before tariffs have values', function () {
    EconomicsFixture::setParameters(array_fill_keys(array_keys(EconomicsFixture::BILL), null), needsSource: true);

    expect(app(ConsumptionConverter::class)->toAnnualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBeNull();
});

it('converts a monthly bill with tariffs, VAT and the fixed fee', function (bool $needsSource) {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS + EconomicsFixture::BILL, $needsSource);

    expect(app(ConsumptionConverter::class)->toAnnualKwh(new Consumption('bill_monthly_eur', 50.0, null)))->toBe(3394.7);
})->with(['confirmed tariffs' => false, 'tariffs awaiting a source' => true]);

it('never returns negative consumption for a tiny bill', function () {
    EconomicsFixture::setParameters(EconomicsFixture::TARIFFS + EconomicsFixture::BILL);

    expect(app(ConsumptionConverter::class)->toAnnualKwh(new Consumption('bill_monthly_eur', 1.0, null)))->toBe(0.0);
});

it('rejects malformed consumption', function (Consumption $consumption) {
    expect(fn () => app(ConsumptionConverter::class)->toAnnualKwh($consumption))->toThrow(InvalidArgumentException::class);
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

- [ ] **Step 3: Implementiraj `toAnnualKwh(Consumption $c): ?float`**

- `kwh_year`: `value` mora postojati i biti ≥ 0 → `round(value, 1)`; ne čita parametre.
- `kwh_monthly`: `values` tačno 12 brojeva, svaki ≥ 0 (bez `null`) → `round(Σ, 1)`; ne čita parametre.
- `bill_monthly_eur`: `value` ≥ 0; `TariffSnapshot::read()` nad `[...PRICE_KEYS, 'vat_rate', 'consumption_nt_share', 'fixed_fee_monthly']`; `withoutValue()` nije prazan → `null` (ugovor: `null` dok tarife nemaju vrijednost; `needs_source` ovdje ne blokira). Inače, uz `q = consumption_nt_share`:

  ```text
  net_bill = value / (1 + vat_rate) − fixed_fee_monthly
  price    = (1 − q)(energy_price_vt + network_fee_vt) + q(energy_price_nt + network_fee_nt) + network_losses_fee + oie_fee
  result   = round(max(net_bill, 0) / price × 12, 1)        // price ≤ 0 → null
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
- Modify (samo ako postoje, pravilo 6 README-a): `->skip('tok: economics')` u `tests/Feature/Contract/*`; redovi ovog toka u `NotImplemented` datasetu `tests/Feature/Foundation/ContainerTest.php` (Zahtjev 1)

- [ ] **Step 1: Spoji `main` ako je orkestrator tražio** — `git merge main` samo ako je stigla poruka „spoji main"; inače preskoči.

- [ ] **Step 2: Ugovorni testovi toka**

Run: `grep -rn "tok: economics" tests/`
Expected: bez pogodaka (economics nema API rutu). Ako ih ima: ukloni `->skip('tok: economics')` sa tih testova i pokreni ih — moraju proći.

- [ ] **Step 3: `ContainerTest`**

Run: `php artisan test --compact tests/Feature/Foundation/ContainerTest.php`
Expected: PASS. Ako padaju redovi `NotImplemented` za `SavingsCalculator`, `Co2Calculator`, `ConsumptionConverter` i provjera je dataset po interfejsu (Zahtjev 1 primijenjen): obriši ta tri reda i ponovi. Ako nije dataset: ne diraj fajl, `hc send t151 "tok economics: ContainerTest očekuje NotImplemented za economics klase (zahtjev 1)"` i čekaj odgovor.

- [ ] **Step 4: Pune provjere**

Run: `php artisan test --compact && vendor/bin/pint --dirty --format agent && vendor/bin/phpstan analyse`
Expected: testovi PASS ili SKIPPED (skip samo `tok: <drugi tok>`); Pint bez izmjena; `[OK] No errors`.

- [ ] **Step 5: Vlasništvo**

Run: `git diff --name-only faza-a...HEAD`
Expected: samo `app/Services/Economics/*`, `tests/Feature/Economics/*` i (ako je bilo Step 2–3) `tests/Feature/Contract/*`, `tests/Feature/Foundation/ContainerTest.php`.

- [ ] **Step 6: Commit** (samo ako su Step 2–3 nešto promijenili)

```bash
git add tests/Feature/Contract tests/Feature/Foundation/ContainerTest.php
git commit -m "test(economics): enable economics contract checks"
```

- [ ] **Step 7: Javi orkestratoru**

```bash
hc send t151 "tok economics: gotovo, stream/economics, SavingsCalculator/Co2Calculator/ConsumptionConverter; ušteda null dok tarife čekaju izvor; <broj> testova u tests/Feature/Economics"
```
