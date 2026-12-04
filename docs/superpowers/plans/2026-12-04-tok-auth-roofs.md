# Tok `auth-roofs` — prijava magic linkom, sačuvani krovovi i brisanje naloga — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Prijava bez lozinke (link na email, 15 min, jednokratan), čuvanje krova iz procjene uz prvo povlačenje serija, čitanje i brisanje sopstvenih krovova, brisanje naloga i stranica `/prijava` po dizajnu.

**Architecture:** `MagicLinkBroker` pravi korisnika i token (u bazi samo SHA-256), šalje `MagicLinkMail` i atomično troši token (`UPDATE … RETURNING`). Krov se uvijek pravi **iz procjene** (`assessment_id`), ne iz brojeva koje šalje pregledač: `RoofFromAssessment` čita `assessments.inputs`, `horizon` i `kwp`, normalizuje obris u jedan poligon, imenuje krov (`RoofLabeler`), vezuje procjenu i pušta `FetchHourlySeries`. Neprijavljen korisnik nosi `assessment_id` kroz link u emailu (`?assessment=<uuid>`), pa se krov sačuva poslije prijave i kad se link otvori u drugom pregledaču. Krovovi se uvijek traže preko vlasnika (`$user->roofs()`), pa je tuđi krov 404. `RoofPresenter` pravi `roof.json`/`roofs.json` sa `Sourced` veličinama (izvori nagiba i strane iz `assessments.roof_geometry`) i `sources` rječnikom.

**Tech Stack:** PHP 8.4, Laravel 13 (session auth, Mailable u redu poslova, Form Request, Policy), Inertia 3 (`Inertia::flash`), PostgreSQL 18 + PostGIS, Pest 5 (`Mail::fake`, `Queue::fake`, `travelTo`); React 19 + TypeScript, Wayfinder, zustand store-ovi Faze A, vitest + Testing Library.

**Spec:** `docs/SPEC.md` (§2 FR-8, §9, §10, §12.1, §14, §16 „Feature testovi", §17 `MAIL_*`) i `docs/superpowers/specs/2026-12-04-voltis-design.md` (§5.1, §6.1, §6.3, §10, §11, §12.1). Ugovori: `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` Task 3, 4, 5, 6, 7 (rate limiter `magic-link`), 8 (`FetchHourlySeries`), 9 (rute, kontroleri, primjeri, `expectMatchesContract`), 10 (`lib/api.ts`, `lib/format.ts`, store-ovi, layout). Dizajn: `docs/design/export/prijava-email-{1440,390}.png`, `prijava-provjeri-email-{1440,390}.png`, `docs/design/tokens.json`, `docs/design/kadrovi/kadar-1-zora-{1440,390}.jpg`. Podaci: `docs/design/data/real-data.json`.

## Zahtjev za izmjenu ugovora — riješeno

Orkestrator je prihvatio svih 5 tačaka i upisao ih u Fazu A, README i dizajn spec (§6.3). Plan prati upisano stanje:

1. **Vlasništvo:** toku pripadaju i `app/Http/Requests/Auth/`, `app/Http/Requests/Roofs/`, `app/Services/Auth/`, `app/Services/SavedRoofs/`, `resources/js/features/auth/` (README).
2. **`roofs.label` (`text`, nullable)** postoji; `DemoRoofsSeeder` upisuje `properties.label`, `RoofFactory::showcase()` ima `label = 'Podgorica, kod ugla Dositeja Obradovića i Aerodromske'`.
3. **`POST /api/roofs` prima `{assessment_id}`** (`roof.request.json`, tip `RoofStoreRequest`); `roof.json`, `roofs.json`, `magic-link.json` su po Prilogu A, uz jednu izmjenu orkestratora: **`calibration` u `roof.json` je samo `{k: Sourced<number|null>, computed_at}`** — puni blok (dani, granice) živi samo u `daily.json` toka `monitoring-api`.
4. **Procjena** (Faza A Task 4): `assessments.inputs` je tačno tijelo `AssessRequest`, `assessments.horizon` = `{terrain: 36, buildings: 36|null, combined: 36}`, `assessments.kwp > 0`.
5. **Tok „Sačuvaj i prati"** (dizajn spec §6.3): prijavljen → `POST /api/roofs`; neprijavljen → `/prijava?assessment=<uuid>`, link u emailu nosi `?assessment`, potvrda prijave sačuva krov i vodi na `/moj-krov`.

## Ispravke po pregledu planova (4.12.2026)

Po `docs/superpowers/plans/review/2026-12-04-odluke.md` (red `auth-roofs` i centralne odluke Faze A):

- **B3 — procjena eMapa zgrade:** `inputs` ima i `emapa_building_id`, a `polygon` je dozvoljen uz njega (zabranjen samo uz `building_id`). Obris: `inputs.polygon`, inače `buildings.geom` za `inputs.building_id`, inače `buildings_emapa.geom` za `inputs.emapa_building_id`; `emapa_building_id` krova dolazi iz `inputs` kad postoji (Odluke, Task 5).
- **B5 — primjeri i `expectMatchesContract`:** Prilog A ima `forecast_fetched_at`/`satellite_fetched_at` `null` (stvarni ishod odmah poslije čuvanja), `connection_kw` i `phases` ostaju goli brojevi kao u primjeru Faze A; nagib i strana nose izvore stvarnog ishoda za `assess.request.json` (korisnik ih nije dirao); `roofs.json` ima i drugi element, krov bez procjene (`kwh_year: null`), jer svaki element niza u odgovoru mora odgovarati bar jednom elementu primjera. Pravila helpera su u Global Constraints.
- **B6 — priprema ugovornih testova** je u Fazi A Task 9; tok samo skida `skip` (Task 1 Step 5, Task 9 Step 1).
- **M3/M13 — izvori nagiba i strane:** `roof.json` ih uzima iz `assessments.roof_geometry.{tilt_deg,aspect_deg}.src` (oblik iz plana `pvgis-assess`; `user` samo kad je korisnik poslao vrijednost), ne pogađa ih iz `inputs` (Task 4).
- **MINOR — „svaki broj je `Sourced`"** usklađeno sa Prilogom A (Global Constraints). **MINOR — obris od više dijelova:** čuva se dio najbliži tački procjene, ne najveći, da sačuvani krov bude onaj za koji je PVGIS računao (Odluke, Task 5).
- **Pinovi Faze A koje tok koristi:** `api.account.destroy` je u `routes/api/roofs.php`, rute monitoringa u `routes/api/monitoring.php` (M24); jest-dom i `cleanup` dolaze iz `resources/js/test/setup.ts` (B2); `ApiError(status, message, errors = {})` (M2); `types/auth.ts` `User = {id, email, name: string | null}`; zaglavlje Faze A ima „Odjava" (forma `POST /auth/logout`), a brisanje krova i naloga zove ekran Moj krov toka `monitoring-ui` (M16) — ovaj tok pravi samo rute.

## Odluke ovog plana

- **Token:** `Str::random(64)` (samo slova i cifre) ide u link; u bazi `hash('sha256', $token)` (64 heks znaka = `char(64)`). Važi `MagicLinkBroker::TTL_MINUTES = 15`; troši se jednom naredbom `update … set used_at = ? where token_hash = ? and used_at is null and expires_at > ? returning user_id` sa vremenom iz PHP-a (`CarbonImmutable::now()`), ne `now()` iz baze — zato `travelTo()` u testovima važi i za bazu, a dva istovremena klika ne mogu oba proći. Raniji, neiskorišćeni linkovi ostaju važeći do isteka (dugme „Pošalji ponovo").
- **HEAD ne troši link** (skeneri pošte): `HEAD /auth/consume/{token}` → 200 bez promjene. Skener koji radi GET ipak može potrošiti link — to rješava samo promjena ugovora (GET pokazuje dugme, POST troši); ovaj tok je ne predlaže.
- **Korisnik** nastaje pri zahtjevu za link (`users.email` je obavezan za `magic_link_tokens.user_id`) preko `User::query()->createOrFirst(['email' => …])`; email se prije validacije `trim`-uje i spušta na mala slova. Odgovor je isti za postojeći i novi email. Ime i telefon se ne traže.
- **Prijava:** `Auth::login($user, remember: true)` + `session()->regenerate()`. Odjava: `logout`, `invalidate`, `regenerateToken`, redirect `/`.
- **Mail** je `ShouldQueue`, markdown šablon; lokalno `MAIL_MAILER=log` (SPEC §17).
- **Greške pri prijavi** idu kao Inertia flash: `error` (link ne važi) na `/prijava`, `warning` (prijava uspjela, krov nije sačuvan) na `/moj-krov`.
- **Krov iz procjene:** polja `roof_type`, `connection_kw`, `phases`, `building_type`, `has_discount` iz `inputs`; `tilt_deg`, `aspect_deg`, `kwp` iz kolona procjene; `horizon_json` = `horizon.combined`; obris redom: `inputs.polygon` (i uz `emapa_building_id` — to je obris koji je korisnik vidio ili nacrtao), inače `buildings.geom` za `inputs.building_id`, inače `buildings_emapa.geom` za `inputs.emapa_building_id`; od MultiPolygon-a ostaje dio najbliži tački procjene (`assessments.lng`/`lat`; dio koji je sadrži ima udaljenost 0), pri istoj udaljenosti veći po površini; `area_m2` = `Geo::areaM2()` sačuvanog obrisa; `grid_cell` = `GridCell::forPoint` centroida; `building_id` = `inputs.building_id`; `emapa_building_id` = `inputs.emapa_building_id`, a kad ga nema, `buildings_emapa` čiji obris sadrži `ST_PointOnSurface` krova.
- **Ponovljeno čuvanje:** procjena je zaključana (`lockForUpdate`) u transakciji. Ista procjena, isti korisnik → isti krov (200, bez novog posla). Procjena čiji krov pripada drugom korisniku → novi krov i kopija procjene (`replicate()`) vezana za njega; tuđa procjena ostaje netaknuta.
- **Naziv krova** (`RoofLabeler`, redom): eMapa parcela koja sadrži tačku krova → „Parcela {parcel_no}, {municipality}"; eMapa objekat koji je sadrži → isto iz njegovih polja; najbliža adresa iz `addresses` do `RoofLabeler::ADDRESS_RADIUS_M = 50` m → „{street} {house_no}, {settlement}"; inače „Krov {n}" (n = broj krovova korisnika sa ovim). Prag je pravilo prikaza, ne tarifa ni fizički faktor, pa nije u `parameters`.
- **Brisanje krova** briše krov, `hourly_series`, `actual_production`, `calibrations` (kaskada iz šeme); njegove procjene ostaju kao anonimne (`roof_id = null`, šema `nullOnDelete`). **Brisanje naloga** briše i procjene vezane za krovove korisnika (sadrže lokaciju i potrošnju), pa korisnika (kaskada: krovovi, serije, paketi, tokeni) i odjavljuje. Krov sa `is_showcase` i nalog koji ga ima se ne brišu (403).
- **ID krova u ruti:** `->where('roof', '[0-9]{1,18}')`; kontroleri primaju `string $roof` (bez implicitnog vezivanja) i traže `$request->user()->roofs()->findOrFail($roof)`.

## Global Constraints

- Tok mijenja samo: `app/Http/Controllers/Auth/`, `app/Http/Requests/Auth/`, `app/Http/Requests/Roofs/`, `app/Services/Auth/`, `app/Services/SavedRoofs/`, `resources/js/features/auth/`, `app/Http/Controllers/Api/Roofs/`, `app/Http/Controllers/Api/Account/`, `app/Policies/`, `app/Mail/`, `resources/views/mail/`, `routes/api/roofs.php`, `routes/web/auth.php`, `resources/js/pages/auth/`, `tests/Feature/Auth/`, `tests/Feature/Roofs/`, plus skidanje `->skip('tok: auth-roofs')` u `tests/Feature/Contract/` (Task 9). Modele, migracije, seed-ove, factory klase, `app/Support`, `app/Contracts`, `app/Jobs`, `bootstrap/`, `config/`, `lang/`, `resources/js/{types,fixtures,stores,lib,layouts,components}/` i `routes/web/pages.php` samo čita; potrebna izmjena → `hc send t151`.
- Imena ruta, putanje i middleware iz Faze A Task 9 ostaju: `auth.magic-link` (`throttle:magic-link`, `guest`), `auth.consume` (`guest`), `auth.logout` (`auth`), `api.roofs.{index,store,show,destroy}` i `api.account.destroy` (`auth`). Stranica `/prijava` je komponenta `auth/login`. Fajlovi ruta po Fazi A: `api.roofs.*` i `api.account.destroy` u `routes/api/roofs.php`, `auth.*` u `routes/web/auth.php`; `api.roofs.forecast|daily|production` su u `routes/api/monitoring.php` (tok `monitoring-api`) i ovaj tok ih ne dira.
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` je globalno); mail `Mail::fake()`, poslovi `Queue::fake()`, vrijeme `travelTo()`. Svaki test koji čuva krov ima `Queue::fake()` — u `.env.testing` je `QUEUE_CONNECTION=sync`, pa bi `FetchHourlySeries` inače stvarno krenuo. Testovi koji čitaju parametre pokreću `$this->seed(ParametersSeeder::class)`. Vrijednosti iz `real` kolona se porede sa `toEqualWithDelta`.
- Tekst za korisnike tačno kako piše u ovom planu (crnogorski, ijekavica); kod, logovi i izuzeci na engleskom. Brojevi u UI-ju kroz `formatNumber` (`sr-Latn-ME`: 3,9; 4.994).
- Na serveru samo email, lokacija krova i proizvodnja (SPEC §14); token nikad u bazi ni u logu u čistom obliku.
- Svaka izmjerena ili izračunata veličina u `roof.json`/`roofs.json` (`area_m2`, `tilt_deg`, `aspect_deg`, `kwp`, `kwh_year`, `specific_yield`, `calibration.k`) je `Sourced` (`Sourced::of`), a odgovor nosi `sources` (`Sources::collect`) za sve korišćene ključeve. Goli brojevi su samo `id`, `centroid`, `connection_kw` i `phases` (unos korisnika prepisan iz procjene), tačno kao u Prilogu A.
- `expectMatchesContract` (Faza A Task 9): `int`/`float` su isti tip; `null` u primjeru dozvoljava bilo šta; `null` u odgovoru prolazi samo gdje je primjer `null`; `sources` se poredi samo po obliku vrijednosti, ne po skupu ključeva; prazan niz prolazi; svaki element niza u odgovoru mora odgovarati obliku bar jednog elementa niza u primjeru (zato `roofs.json` ima i krov bez procjene). Odgovor krova **bez procjene** se ne poredi sa `roof.json` (`assessment` je u primjeru objekat, a nije niz), a `*_fetched_at` sa vremenom prolazi (u primjeru `null`).
- Frontend URL-ove pravi preko Wayfinder-a (`@/actions/…`, `@/routes/…`); HTTP preko `apiPost` iz `@/lib/api`.
- PHPStan (`phpstan.neon`) prolazi: array shape u PHPDoc-u, `final` klase, tipovi parametara i povratnih vrijednosti.

## Review Focus

1. **Isti čovjek, drugačije napisan email** (`" Ime@Primjer.ME "` pa `ime@primjer.me`) — jedan nalog, dva tokena, odgovor nosi `ime@primjer.me`. → test u Task 2.
2. **Link otvoren dvaput, posle isteka, skraćen ili „otvoren" HEAD zahtjevom skenera** — samo prvi GET prijavljuje; ostali vode na `/prijava` sa porukom, nikad 500, a HEAD ne troši link. → testovi u Task 3.
3. **Dvostruki klik na „Sačuvaj i prati"** (isti `assessment_id` dvaput) — jedan krov, jedan `FetchHourlySeries`, drugi odgovor 200 sa istim `id`. → test u Task 5.
4. **Tuđ, nepostojeći, nenumerički ili prevelik ID krova** (`abc`, `-1`, `1e3`, `99999999999999999999`) — 404, nikad 403 ili 500 (bigint prekoračenje). → testovi u Task 4.
5. **Brisanje krova sa naslovne strane ili demo naloga** — 403 sa porukom; inače bi landing ostao bez podataka. → testovi u Task 7.
6. **Procjena eMapa zgrade** (`emapa_building_id` + nacrtan `polygon`, i bez `polygon`) — krov se sačuva (201), obris je onaj iz zahtjeva ili iz `buildings_emapa`, `emapa_building_id` iz zahtjeva; nikad 422 „Ova procjena ne može da se sačuva kao krov." → testovi u Task 5.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera, bez commita)

- [ ] **Step 1: Grana i baze** — `git merge-base --is-ancestor faza-a HEAD && echo ok` → `ok`; `git branch --show-current` → `stream/auth-roofs`; `grep DB_DATABASE .env .env.testing` → `voltis_auth-roofs` i `voltis_auth-roofs_testing`.
- [ ] **Step 2: Ugovori koje tok koristi postoje**

```bash
ls app/Models/{User,MagicLinkToken,Roof,Assessment,Calibration,DocumentPack}.php \
   app/Support/{Geo,GridCell,Parameters,Sources,Sourced}.php app/Jobs/FetchHourlySeries.php \
   app/Http/Controllers/Auth/{MagicLinkController,LogoutController}.php \
   app/Http/Controllers/Api/Roofs/RoofController.php app/Http/Controllers/Api/Account/AccountController.php \
   routes/api/roofs.php routes/web/auth.php resources/js/pages/auth/login.tsx \
   resources/js/fixtures/{roof,roofs,magic-link}.json resources/js/lib/api.ts resources/js/stores/assessment.ts \
   tests/Support/Contract.php database/seeders/ParametersSeeder.php \
   database/factories/AssessmentFactory.php resources/js/test/setup.ts resources/js/types/auth.ts
```

Expected: svi postoje, i `resources/js/fixtures/roof.request.json`. `php artisan db:table roofs` ima `label`. `User` ima `email` u `$fillable`. `apiPost` prima punu putanju (ne dodaje `/api`) i baca `ApiError` (konstruktor `(status: number, message: string, errors = {})`). `types/auth.ts` ima `User = { id: number; email: string; name: string | null }`. `AssessmentFactory` ima stanje `showcase()`, a `roof_geometry` iz factory klase ima `tilt_deg` i `aspect_deg` kao `Sourced` (`{value, src}`, oblik iz plana `pvgis-assess`). `package.json` ima `lucide-react` (inače ikonice u Task 8 kao inline SVG). Razlika → `hc send t151 "tok auth-roofs: <fajl> se razlikuje od plana: <šta>"` i čekaj.
- [ ] **Step 3: Rute** — `php artisan route:list --path=auth` i `--path=api/roofs`, `--path=api/account` → imena i middleware iz Global Constraints; `grep -n "account" routes/api/roofs.php` → ruta `api.account.destroy` je tu.
- [ ] **Step 4: Testovi Faze A prolaze** — `php artisan migrate:fresh --seed && php artisan test --compact` → sve PASS ili SKIPPED.
- [ ] **Step 5: Zapiši stanje za Task 9** — `grep -rn "tok: auth-roofs" tests` → ugovorni testovi u `tests/Feature/Contract/` (nijedan red u `ContainerTest.php` — tok ne implementira interfejs iz `app/Contracts`). Uporedi ključeve primjera sa Prilogom A: `jq -r '[paths(scalars) | map(tostring) | join(".")] | .[]' resources/js/fixtures/roof.json` (isto za `roofs.json`, `magic-link.json`); `jq '.forecast_fetched_at, .satellite_fetched_at' resources/js/fixtures/roof.json` → `null` `null`; `jq '[.roofs[].kwh_year == null]' resources/js/fixtures/roofs.json` → `[false, true]`. Pripremu tih testova piše Faza A (B6) i tok je ne mijenja; provjeri da: POST pravi procjenu (`Assessment::factory()->showcase()`) i ima `Queue::fake()`; show i index imaju krov vlasnika **sa vezanom procjenom** (bez nje su `assessment` i `kwh_year` `null`, a primjer ima objekat → pad po pravilima helpera); destroy i account brišu krov **bez** `is_showcase` (showcase → 403 po Odlukama). Bilo koja razlika → `hc send t151 "tok auth-roofs: priprema ugovornog testa <ime>: <šta>"` i čekaj.

---

### Task 2: Zahtjev za magic link i email

**Files:**
- Create: `app/Services/Auth/MagicLinkBroker.php`
- Create: `app/Http/Requests/Auth/MagicLinkRequest.php`
- Create: `app/Mail/MagicLinkMail.php`, `resources/views/mail/magic-link.blade.php`
- Modify: `app/Http/Controllers/Auth/MagicLinkController.php` (`store`)
- Test: `tests/Feature/Auth/MagicLinkRequestTest.php`

**Interfaces:**
- Consumes: `User::magicLinkTokens()`; tabela `magic_link_tokens` (`user_id`, `token_hash`, `expires_at`, `used_at`, `created_at`); rate limiter `magic-link` (Faza A Task 7).
- Produces:
  - `MagicLinkBroker::TTL_MINUTES = 15`; `MagicLinkBroker::hash(string $token): string` (statička, `hash('sha256', …)`).
  - `MagicLinkBroker::send(string $email, ?string $assessmentId): CarbonImmutable` — `$email` je već normalizovan; `createOrFirst` korisnika, red u `magic_link_tokens` (`DB::table` insert), `Mail::to($email)->queue(new MagicLinkMail($url))`; vraća `expires_at`. `$url` = `route('auth.consume', ['token' => $token] + ($assessmentId ? ['assessment' => $assessmentId] : []))` (apsolutni).
  - `MagicLinkMail` (`ShouldQueue`): `__construct(public string $url)`; naslov `Link za prijavu na Voltis`; `Content(markdown: 'mail.magic-link')`.
  - `MagicLinkRequest`: `prepareForValidation()` → `email` = `Str::lower(trim(…))` kad je string; pravila `email` → `['required', 'string', 'email:rfc', 'max:254']`, `assessment_id` → `['nullable', 'uuid']`; `attributes()` → `['email' => 'email adresa', 'assessment_id' => 'procjena']`.
  - `MagicLinkController::store(MagicLinkRequest $request, MagicLinkBroker $broker): JsonResponse` — 200, `{"message": "Poslali smo link za prijavu na <email>.", "email": "<email>", "expires_at": "<ISO UTC, Z>"}`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `Mail::fake()`; `travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'))`)

```php
it('sends a magic link to a new email', function () {
    $response = $this->postJson(route('auth.magic-link'), ['email' => 'ime@primjer.me']);

    $response->assertOk()->assertExactJson([
        'message' => 'Poslali smo link za prijavu na ime@primjer.me.',
        'email' => 'ime@primjer.me',
        'expires_at' => '2026-12-04T10:15:00Z',
    ]);
    expectMatchesContract($response, 'magic-link.json');

    $user = User::sole();
    $row = DB::table('magic_link_tokens')->sole();
    expect($user->email)->toBe('ime@primjer.me')
        ->and($row->user_id)->toBe($user->id)
        ->and($row->used_at)->toBeNull()
        ->and(CarbonImmutable::parse($row->expires_at)->equalTo('2026-12-04T10:15:00Z'))->toBeTrue();

    Mail::assertQueued(MagicLinkMail::class, function (MagicLinkMail $mail) use ($row) {
        $token = Str::of($mail->url)->after('/auth/consume/')->before('?')->toString();

        return $mail->hasTo('ime@primjer.me')
            && strlen($token) === 64
            && MagicLinkBroker::hash($token) === trim($row->token_hash)
            && ! str_contains($row->token_hash, $token);
    });
});
```

Ostali testovi u istom fajlu:
- `it('normalizes the email so one person has one account')` — `" Ime@Primjer.ME "` pa `ime@primjer.me` → oba 200, `json('email') === 'ime@primjer.me'`; `User::count() === 1`; `magic_link_tokens` 2 reda.
- `it('answers the same for a known email')` — postojeći `User::factory()->create(['email' => 'ime@primjer.me'])` → isti `assertExactJson` kao gore; `User::count() === 1`; token pripada tom korisniku.
- `it('rejects an invalid email', ...)->with([...])` — `[]`, `['email' => '']`, `['email' => 'nije-email']`, `['email' => str_repeat('a', 250).'@x.me']` → 422 sa `errors.email`; `User::count() === 0`; `Mail::assertNothingQueued()`.
- `it('carries the assessment into the link')` — `assessment_id` = `'0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61'` → `$mail->url` završava sa `?assessment=0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61`; `assessment_id = 'abc'` → 422 sa `errors.assessment_id`.
- `it('throttles repeated requests for the same email')` — 5 zahtjeva → 200, šesti → 429.
- `it('writes the link into the email')` — `(new MagicLinkMail('https://voltis.test/auth/consume/'.str_repeat('a', 64)))`: `assertHasSubject('Link za prijavu na Voltis')`, `assertSeeInHtml` URL-a, `'Prijavi se'`, `'Link važi 15 minuta i može se iskoristiti jednom.'`; `assertSeeInText` URL-a.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Auth/MagicLinkRequestTest.php` (kontroler vraća 501).

- [ ] **Step 3: Implementiraj** — klase iz Interfaces (`php artisan make:request Auth/MagicLinkRequest --no-interaction`, `php artisan make:mail MagicLinkMail --markdown=mail.magic-link --no-interaction`, `php artisan make:class Services/Auth/MagicLinkBroker --no-interaction`). Šablon `mail.magic-link` (`x-mail::message`), tačan tekst:

```
Zdravo,

klikni na dugme da se prijaviš na Voltis.

[dugme „Prijavi se" → $url]

Link važi 15 minuta i može se iskoristiti jednom.

Ako ovu poruku ne očekuješ, slobodno je zanemari — bez klika na link niko ne može da se prijavi tvojim emailom.

Voltis
```

- [ ] **Step 4: Pokreni — PASS** (ista komanda).

- [ ] **Step 5: Commit** — `git add app/Services/Auth app/Http/Requests/Auth app/Mail resources/views/mail app/Http/Controllers/Auth tests/Feature/Auth && git commit -m "feat(auth): request a magic link by email"`

---

### Task 3: Prijava linkom i odjava

**Files:**
- Modify: `app/Services/Auth/MagicLinkBroker.php` (`consume`)
- Modify: `app/Http/Controllers/Auth/MagicLinkController.php` (`consume`), `app/Http/Controllers/Auth/LogoutController.php`
- Test: `tests/Feature/Auth/MagicLinkConsumeTest.php`, `tests/Feature/Auth/LogoutTest.php`

**Interfaces:**
- Consumes: `MagicLinkBroker::send`, `MagicLinkBroker::hash` (Task 2).
- Produces:
  - `MagicLinkBroker::consume(string $token): ?User` — jedna `update … returning user_id` naredba iz Odluka; `null` za nepoznat, iskorišćen ili istekao token i za token koji nije 64 slova/cifre (bez upita).
  - `MagicLinkController::consume(Request $request, string $token, MagicLinkBroker $broker): Response` — HEAD → `response('', 200)`; `null` → `Inertia::flash('error', 'Link za prijavu je istekao ili je već iskorišćen. Pošalji novi.')` + `redirect()->route('login')`; inače prijava iz Odluka + `redirect()->route('roofs.index')`. (Čuvanje krova iz `?assessment` dodaje Task 6.)
  - `LogoutController::__invoke(Request $request): RedirectResponse` → `redirect()->route('home')`.
  - Test pomoćnik u `MagicLinkConsumeTest.php`: `function issueLink(string $email = 'ime@primjer.me', ?string $assessmentId = null): string` — `Mail::fake()`, `app(MagicLinkBroker::class)->send(...)`, vraća `$mail->url` iz `Mail::queued(MagicLinkMail::class)->last()`.

- [ ] **Step 1: Napiši testove koji padaju** (`travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'))`)
  - `it('logs the user in once and sends them to Moj krov')` — `$this->get(issueLink())` → `assertRedirect('/moj-krov')`; `assertAuthenticatedAs(User::sole())`; `magic_link_tokens.used_at` = 2026-12-04T10:00Z.
  - `it('refuses a link that was already used')` — isti URL drugi put (poslije `Auth::logout()`) → `assertRedirect('/prijava')`, `assertInertiaFlash('error', 'Link za prijavu je istekao ili je već iskorišćen. Pošalji novi.')`, `assertGuest()`.
  - `it('refuses an expired link')` — `travelTo(2026-12-04T10:15:01Z)` pa GET → isto kao gore. Uz to: drugi link izdat u 10:00, GET u 10:14:59 → prijavljen.
  - `it('refuses unknown or malformed tokens', ...)->with([...])` — `'x'`, `str_repeat('a', 64)`, `str_repeat('a', 65)`, `'..%2F..%2Fetc'` → `assertRedirect('/prijava')` sa istim flash-om, `assertGuest()`.
  - `it('does not spend the link on a HEAD request')` — `$this->call('HEAD', $url)` → 200, `used_at` `null`, gost; zatim GET → prijavljen.
  - `it('keeps an older link valid after a new one is sent')` — `issueLink()` dvaput; prvi URL → prijavljen.
  - `LogoutTest`: `it('logs out and goes home')` — `actingAs($user)->post(route('auth.logout'))` → `assertRedirect('/')`, `assertGuest()`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Auth/MagicLinkConsumeTest.php tests/Feature/Auth/LogoutTest.php`

- [ ] **Step 3: Implementiraj** `consume` i `LogoutController` iz Interfaces.

- [ ] **Step 4: Pokreni — PASS** (ista komanda), pa `php artisan test --compact tests/Feature/Auth`.

- [ ] **Step 5: Commit** — `git add app/Services/Auth app/Http/Controllers/Auth tests/Feature/Auth && git commit -m "feat(auth): single-use magic link login and logout"`

---

### Task 4: Čitanje krovova, vlasništvo i oblik odgovora

**Files:**
- Create: `app/Policies/RoofPolicy.php`
- Create: `app/Services/SavedRoofs/RoofPresenter.php`
- Create: `tests/Feature/Roofs/RoofsFixtures.php`
- Modify: `app/Http/Controllers/Api/Roofs/RoofController.php` (`index`, `show`), `routes/api/roofs.php` (ograničenje `roof`)
- Test: `tests/Feature/Roofs/RoofReadTest.php`, `tests/Feature/Roofs/RoofOwnershipTest.php`

**Interfaces:**
- Consumes: `Roof` (`calibration`, `assessments`), `Geo::selectGeoJson`, `Sourced::of`, `Sources::collect`; `expectMatchesContract`.
- Produces:
  - `RoofPolicy::view(User $user, Roof $roof): bool` (vlasnik); `RoofPolicy::delete(User $user, Roof $roof): Response` — vlasnik i `! is_showcase`, inače `Response::deny('Krov sa naslovne strane se ne može obrisati.')`. Laravel ga nalazi po imenu.
  - `RoofPresenter::query(User $user): HasMany` — `$user->roofs()` sa `select('roofs.*')`, `Geo::selectGeoJson('geom', 'geometry_geojson')`, `ST_Y(ST_Centroid(geom)) as centroid_lat`, `ST_X(ST_Centroid(geom)) as centroid_lng`, `with(['calibration', 'assessments'])`.
  - `RoofPresenter::detail(Roof $roof, int $position): array` — oblik `roof.json` (Prilog A); `RoofPresenter::summary(Roof $roof, int $position): array` — jedan element `roofs.json`; `RoofPresenter::withSources(array $payload): array` — skupi sve `src` vrijednosti iz `$payload` (rekurzivno) i doda `sources` = `Sources::collect(<jedinstveni ključevi>)`.
  - Pravila vrijednosti: `label` = `$roof->label ?? "Krov {$position}"`; posljednja procjena = najnoviji `created_at`; `area_m2` src `voltis`; vrijednosti `tilt_deg`/`aspect_deg` su kolone krova, a src = `roof_geometry.tilt_deg.src` / `roof_geometry.aspect_deg.src` posljednje procjene (oblik iz plana `pvgis-assess`: `user` samo kad je korisnik poslao vrijednost, inače npr. `param:default_tilt_sloped`, `pvgis`, `overture`, `voltis`), `voltis` bez procjene ili bez tog ključa; `kwp` src `user` kad `inputs.overrides.kwp !== null`, `rules` uz procjenu, `voltis` bez nje (isto pravilo kao `production.kwp` u `pvgis-assess`); `assessment` = `null` bez procjene; `calibration` uvijek postoji i ima tačno `{k: Sourced::of(<calibrations.k ili null>, 'voltis'), computed_at}` (oba `null`-vrijednosti bez reda u `calibrations`); vremena `toIso8601ZuluString()` ili `null`; `centroid` = `[lat, lng]` sa 5 decimala.
  - `RoofController::index(Request $request, RoofPresenter $presenter): JsonResponse` — krovovi po `id`; `RoofController::show(Request $request, string $roof, RoofPresenter $presenter): JsonResponse` — `findOrFail` kroz `query()`, `Gate::authorize('view', …)`, `position` = broj krovova korisnika sa `id <= $roof`.
  - Rute `api.roofs.show` i `api.roofs.destroy`: `->where('roof', '[0-9]{1,18}')`.
  - `Tests\Feature\Roofs\RoofsFixtures` (statičke metode; koriste ih Task 4–7):
    - `realData(): array` (dekodiran `docs/design/data/real-data.json`); `outline(): array` — GeoJSON `Polygon` iz `roof.outline_lonlat`; `terrain(): array` — `horizon.terrain_36_from_north_cw`;
    - `assessment(array $changes = [], ?Roof $roof = null): Assessment` — atributi = `Assessment::factory()->raw(['roof_id' => $roof?->id])` (oblici `roof_geometry`, `economics`, `rules_fired` iz factory klase — M3), preko njih ove vrijednosti, pa `$changes`, pa `Assessment::factory()->create($atributi)`: `inputs` = `{building_id: null, emapa_building_id: null, polygon: outline(), roof_type: 'gable', tilt_deg: 30, aspect_deg: 54, consumption: {kind: 'kwh_year', value: 5000, values: null}, connection_kw: 11, phases: 3, has_discount: false, building_type: 'house', overrides: {kwp: null, price_per_kwp: null, usable_factor: null, panel_wp_per_m2: null}}` (ključevi redom kao `AssessInputData::toArray` u `pvgis-assess`), `roof_geometry.tilt_deg` = `{value: 30.0, src: 'user'}`, `roof_geometry.aspect_deg` = `{value: 54.0, src: 'user'}`, `horizon` = `{terrain: terrain(), buildings: null, combined: terrain()}`, `kwp` 3.9, `tilt_deg` 30, `aspect_deg` 54, `lat` 42.43226, `lng` 19.27724, `kwh_year` 4994, `kwh_month` = `pvgis.kwh_month`, `specific_yield` 1280.4, `in_montenegro` true, `fetched_at` 2026-12-04T09:45:49Z; `$changes` su dot ključevi (`'inputs.polygon' => null`) primijenjeni sa `data_set`;
    - `insertBuilding(string $id, array $geometry): void`, `insertParcel(int $id, string $parcelNo, string $municipality, array $geometry): void`, `insertEmapaBuilding(int $id, array $geometry): void` (`parcel_no` '2090/144', `cadastral_municipality` 'Podgorica III', `municipality` 'Podgorica', `area_m2` 159.93), `insertAddress(string $label, string $settlement, string $street, ?string $houseNo, float $lat, float $lng): void` — `DB::table` upis, geometrija preko `Geo` (`multi(fromGeoJson())`, `point()`).
    - `roofFromAssessment(User $user, ?Assessment $assessment = null): Roof` — `app(RoofFromAssessment::class)->save($user, ($assessment ?? self::assessment())->id)->roof`; dodaje se u Task 5 (testovi Task 4 koriste `Roof::factory()`).

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `$this->seed(ParametersSeeder::class)`)
  - `RoofReadTest`:
    - `it('lists only my roofs in id order')` — korisnik sa `Roof::factory()->showcase()` i još jednim `Roof::factory()->create(['label' => null])` (naslov „Krov 2"), drugi korisnik sa jednim krovom → `getJson('/api/roofs')` 200, `json('roofs')` ima 2 elementa po rastućem `id`; prvi: `kwp.value` 3.9, `kwp.src` `voltis`, `kwh_year` `null`, drugi: `label === 'Krov 2'`; `centroid` ≈ `[42.43226, 19.27724]` (± 0.00005); `json('sources')` ima ključ `voltis`; `expectMatchesContract($response, 'roofs.json')` (oba krova su bez procjene i odgovaraju drugom elementu primjera).
    - `it('shows a roof with its latest assessment and calibration')` — showcase krov korisnika; dvije procjene za njega (`RoofsFixtures::assessment(['created_at' => '2026-12-01T00:00:00Z'], $roof)` i `assessment(['kwh_year' => 5100, 'created_at' => '2026-12-03T00:00:00Z'], $roof)`); `calibrations` red `k 0.92`, `window_days 20`, `deviation_before_pct 12.5`, `deviation_after_pct 3.1`, `computed_at 2026-12-04T03:00:00Z` → `json('assessment.kwh_year')` = `{value: 5100, unit: 'kWh', src: 'pvgis'}`, `json('assessment.id')` = novija, `json('tilt_deg.src') === 'user'`, `json('kwp.src') === 'rules'`, `json('calibration.k.value') == 0.92` (delta 0.001), `json('calibration.k.src') === 'voltis'`, `json('calibration.computed_at') === '2026-12-04T03:00:00Z'`, `array_keys(json('calibration')) === ['k', 'computed_at']`; `json('sources')` ima `pvgis`, `user`, `rules`, `voltis`; `expectMatchesContract($response, 'roof.json')`.
    - `it('takes tilt and aspect sources from the assessment')` — krov korisnika (`Roof::factory()->for($user)`) i procjena za njega sa `['inputs.tilt_deg' => null, 'inputs.aspect_deg' => null, 'roof_geometry.tilt_deg' => ['value' => 30.0, 'src' => 'param:default_tilt_sloped'], 'roof_geometry.aspect_deg' => ['value' => 55.0, 'src' => 'voltis']]` → `json('tilt_deg.src') === 'param:default_tilt_sloped'`, `json('aspect_deg.src') === 'voltis'`, `json('sources')` ima ključ `param:default_tilt_sloped`; `expectMatchesContract($response, 'roof.json')`.
    - `it('shows a seeded roof without an assessment')` — showcase krov bez procjena i kalibracije (bez `expectMatchesContract` — vidi Global Constraints) → `assessment` `null`, `tilt_deg.src` i `aspect_deg.src` `voltis`, `kwp.src` `voltis`, `calibration` = `{k: {value: null, src: 'voltis'}, computed_at: null}`, `area_m2.value` 159.93 ± 2 %, `grid_cell` `'42.4375_19.2875'`, `geometry.type` `'Polygon'`, `label === 'Podgorica, kod ugla Dositeja Obradovića i Aerodromske'`.
    - `it('reports when each layer was refreshed')` — `forecast_fetched_at` 2026-12-04T09:45:49Z, `satellite_fetched_at` `null` → `json('forecast_fetched_at') === '2026-12-04T09:45:49Z'`, `json('satellite_fetched_at') === null`.
  - `RoofOwnershipTest`:
    - `it('hides other users roofs')` — `actingAs($me)->getJson("/api/roofs/{$othersRoof->id}")` → 404 (brisanje tuđeg krova testira Task 7).
    - `it('answers 404 for malformed roof ids', ...)->with(['abc', '-1', '1e3', '99999999999999999999'])` — `actingAs($me)->getJson("/api/roofs/{$id}")` → 404.
    - `it('requires a session', ...)->with([['GET', '/api/roofs'], ['GET', '/api/roofs/1'], ['DELETE', '/api/roofs/1'], ['DELETE', '/api/account']])` → 401.
    - `it('lets only the owner view a roof')` — `Gate::forUser($owner)->allows('view', $roof)` true, `Gate::forUser($other)->allows('view', $roof)` false; `Gate::forUser($owner)->inspect('delete', $showcase)->message() === 'Krov sa naslovne strane se ne može obrisati.'`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Roofs/RoofReadTest.php tests/Feature/Roofs/RoofOwnershipTest.php`

- [ ] **Step 3: Implementiraj** policy, presenter, `index`, `show` i ograničenje rute iz Interfaces (`php artisan make:policy RoofPolicy --model=Roof --no-interaction`). `geometry` = `json_decode($roof->geometry_geojson, true)`.

- [ ] **Step 4: Pokreni — PASS** (ista komanda).

- [ ] **Step 5: Commit** — `git add app/Policies app/Services/SavedRoofs app/Http/Controllers/Api/Roofs routes/api/roofs.php tests/Feature/Roofs && git commit -m "feat(roofs): list and show my roofs with sources"`

---

### Task 5: Čuvanje krova iz procjene

**Files:**
- Create: `app/Services/SavedRoofs/{RoofFromAssessment,SavedRoof,UnsavableAssessment,RoofLabeler}.php`
- Create: `app/Http/Requests/Roofs/StoreRoofRequest.php`
- Modify: `app/Http/Controllers/Api/Roofs/RoofController.php` (`store`), `tests/Feature/Roofs/RoofsFixtures.php` (`roofFromAssessment`)
- Test: `tests/Feature/Roofs/SaveRoofTest.php`, `tests/Feature/Roofs/RoofLabelerTest.php`

**Interfaces:**
- Consumes: `RoofPresenter` (Task 4), `RoofsFixtures` (Task 4), `Geo`, `GridCell::forPoint`, `FetchHourlySeries`.
- Produces:
  - `SavedRoof` (`final readonly`): `Roof $roof`, `bool $created`.
  - `UnsavableAssessment extends RuntimeException` — `__construct(public string $reason)`; poruka je `$reason` (engleski, za log).
  - `RoofLabeler::ADDRESS_RADIUS_M = 50`; `RoofLabeler::label(float $lat, float $lng, int $roofNumber): string` — pravila iz Odluka; adresa po `ST_Distance(point::geography, tačka::geography)`, uz `ST_DWithin` na isti prag; `house_no` `null` → „{street}, {settlement}"; `street === settlement` → „{street} {house_no}".
  - `RoofFromAssessment::save(User $user, string $assessmentId): SavedRoof` — algoritam ispod; baca `ModelNotFoundException` za nepostojeću procjenu i `UnsavableAssessment` za neupotrebljivu.
  - `StoreRoofRequest`: `assessment_id` → `['bail', 'required', 'uuid', 'exists:assessments,id']`; `attributes()` → `['assessment_id' => 'procjena']`.
  - `RoofController::store(StoreRoofRequest $request, RoofFromAssessment $saver, RoofPresenter $presenter): JsonResponse` — 201 za novi krov, 200 za postojeći, tijelo `withSources(detail($roof, <pozicija kao u show>))`; `UnsavableAssessment` → `Log::warning('roofs.unsavable_assessment', ['assessment_id' => …, 'reason' => …])` i `ValidationException::withMessages(['assessment_id' => 'Ova procjena ne može da se sačuva kao krov.'])`.

Algoritam `save()` (redosljed koji potpisi ne određuju):
1. `DB::transaction`: `Assessment::whereKey($id)->lockForUpdate()->firstOrFail()`.
2. Ako `roof_id` pokazuje na krov ovog korisnika → `SavedRoof($roof, false)`.
3. `Validator::make([...($assessment->inputs ?? []), 'horizon' => $assessment->horizon['combined'] ?? null, 'kwp' => …, 'tilt_deg' => …, 'aspect_deg' => …], [...])`: `roof_type` in `flat,mono,gable`; `building_type` in `house,apartment_building,other`; `phases` in `1,3`; `connection_kw` numeric `> 0`; `has_discount` boolean; `emapa_building_id` nullable integer; `horizon` niz od tačno 36 brojeva; `kwp` `> 0`; `tilt_deg` 0–90; `aspect_deg` −180–180. Pad → `UnsavableAssessment` sa prvom porukom.
4. Obris (redom, prvi koji postoji): `inputs.polygon` tipa `Polygon`/`MultiPolygon` (i kad uz njega stoji `emapa_building_id`); inače `inputs.building_id` → `buildings.geom` tog reda; inače `inputs.emapa_building_id` → `buildings_emapa.geom` tog reda. Od izabrane geometrije ostaje jedan dio iz `ST_Dump(...)`: `order by ST_Distance(dio::geography, ST_SetSRID(ST_MakePoint(<assessments.lng>, <assessments.lat>), 4326)::geography), ST_Area(dio::geography) desc limit 1`. Nijedan izvor, nepostojeći red, drugi tip geometrije ili `QueryException` iz PostGIS-a → `UnsavableAssessment`. Jednim `selectOne` nad tim izrazom uzmi `ST_AsGeoJSON`, `ST_Area(ST_Transform(g, 32634))`, centroid i `ST_PointOnSurface`.
5. Upis krova: geometrija `Geo::fromGeoJson(<GeoJSON iz koraka 4>)`, ostala polja iz Odluka (`building_id` i `emapa_building_id` iz `inputs`; `emapa_building_id` bez njega po tački na površini), `label` = `RoofLabeler::label(<tačka na površini>, $user->roofs()->count() + 1)`, `is_showcase` false.
6. Procjena bez krova → `roof_id` = novi krov; procjena sa tuđim krovom → `replicate()` sa `roof_id` = novi krov.
7. Poslije transakcije, samo za novi krov: `FetchHourlySeries::dispatch()`.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `Queue::fake()`, `$this->seed(ParametersSeeder::class)`)

```php
it('saves a roof from an assessment', function () {
    $user = User::factory()->create();
    $assessment = RoofsFixtures::assessment();

    $response = $this->actingAs($user)->postJson('/api/roofs', ['assessment_id' => $assessment->id]);

    $response->assertCreated();
    expectMatchesContract($response, 'roof.json');
    $roof = $user->roofs()->sole();
    expect($response->json('id'))->toBe($roof->id)
        ->and([$roof->roof_type, $roof->building_type, $roof->phases, $roof->has_discount])->toBe(['gable', 'house', 3, false])
        ->and($roof->tilt_deg)->toEqualWithDelta(30, 0.001)
        ->and($roof->aspect_deg)->toEqualWithDelta(54, 0.001)
        ->and($roof->kwp)->toEqualWithDelta(3.9, 0.001)
        ->and($roof->connection_kw)->toEqualWithDelta(11, 0.001)
        ->and($roof->area_m2)->toEqualWithDelta(159.93, 159.93 * 0.02)
        ->and($roof->horizon_json)->toHaveCount(36)
        ->and($roof->horizon_json[0])->toEqualWithDelta(3.8, 0.001)
        ->and($roof->grid_cell)->toBe('42.4375_19.2875')
        ->and($roof->is_showcase)->toBeFalse()
        ->and($roof->label)->toBe('Krov 1')
        ->and($assessment->fresh()->roof_id)->toBe($roof->id);
    Queue::assertPushed(FetchHourlySeries::class, 1);
});
```

Ostali testovi u `SaveRoofTest.php`:
- `it('returns the same roof when the assessment is saved twice')` — dva ista POST-a → 201 pa 200, isti `id`; `Roof::count() === 1`; `Queue::assertPushed(FetchHourlySeries::class, 1)`.
- `it('saves a copy when another user already saved the assessment')` — A sačuva, B sačuva istu → B 201; `Assessment::count() === 2`; originalna procjena i dalje ima `roof_id` krova A; kopija ima `roof_id` krova B i `kwh_year` 4994.
- `it('takes the outline from the overture building')` — `RoofsFixtures::insertBuilding('08b1e5a3d4c2ffff0200', RoofsFixtures::outline())`; procjena sa `'inputs.polygon' => null`, `'inputs.building_id' => '08b1e5a3d4c2ffff0200'` → 201; `building_id === '08b1e5a3d4c2ffff0200'`; `area_m2` 159.93 ± 2 %.
- `it('keeps the part of a multipolygon outline under the assessed point')` — `inputs.polygon` = `MultiPolygon` od obrisa i kvadrata stranice 0,001° (≈ 9.000 m², veći od obrisa) sa donjim lijevim uglom u 19.26 / 42.44; tačka procjene 42.43226 / 19.27724 je u obrisu → `area_m2` 159.93 ± 2 %, `grid_cell` `'42.4375_19.2875'`.
- `it('takes the outline from the eMapa building')` — `insertEmapaBuilding(173393, RoofsFixtures::outline())`; procjena sa `'inputs.polygon' => null, 'inputs.emapa_building_id' => 173393` → 201; `emapa_building_id === 173393`, `building_id` `null`, `area_m2` 159.93 ± 2 %.
- `it('keeps the drawn outline of an eMapa building')` — `insertEmapaBuilding(173393, <kvadrat stranice 0,001° sa donjim lijevim uglom u 19.26 / 42.44>)`; procjena sa `'inputs.emapa_building_id' => 173393` (obris ostaje `outline()`) → 201; `area_m2` 159.93 ± 2 %; `emapa_building_id === 173393` (iz `inputs`, iako eMapa obris ne sadrži krov).
- `it('links the eMapa building under the roof')` — bez `emapa_building_id` u procjeni, `insertEmapaBuilding(173393, RoofsFixtures::outline())` → `emapa_building_id === 173393`.
- `it('refuses an assessment that cannot become a roof', ...)->with([...])` — izmjene procjene: `['inputs.polygon' => null]`; `['inputs.polygon' => null, 'inputs.building_id' => 'nepostoji']`; `['inputs.polygon' => null, 'inputs.emapa_building_id' => 999999]`; `['inputs.polygon' => ['type' => 'Point', 'coordinates' => [19.27, 42.43]]]`; `['inputs.polygon' => ['type' => 'Polygon', 'coordinates' => [[[19.27, 42.43]]]]]`; `['horizon.combined' => array_slice(RoofsFixtures::terrain(), 0, 35)]`; `['kwp' => 0]`; `['inputs.roof_type' => 'dome']` → 422, `json('errors.assessment_id.0') === 'Ova procjena ne može da se sačuva kao krov.'`; `Roof::count() === 0`; `Queue::assertNothingPushed()`.
- `it('validates the assessment id', ...)->with([[[]], [['assessment_id' => 'abc']], [['assessment_id' => '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61']]])` → 422 sa `errors.assessment_id`.
- `it('requires a session to save')` — gost → 401.

`RoofLabelerTest.php` (tačka 42.43226 / 19.27724):
- `it('names the roof after the eMapa parcel')` — `insertParcel(1, '2090/144', 'Podgorica', RoofsFixtures::outline())` → `label(…, 1) === 'Parcela 2090/144, Podgorica'`.
- `it('names the roof after the eMapa building when there is no parcel')` — `insertEmapaBuilding(173393, outline())` → `'Parcela 2090/144, Podgorica'`.
- `it('names the roof after the nearest address within 50 m')` — `insertAddress('Podgorica, Aerodromska 22', 'Podgorica', 'Aerodromska', '22', 42.431993, 19.277539)` i `insertAddress('Podgorica, Aerodromska 15', 'Podgorica', 'Aerodromska', '15', 42.4340, 19.2772)` → `'Aerodromska 22, Podgorica'`.
- `it('falls back to a numbered roof')` — samo adresa na 42.4340 / 19.2772 (~190 m) → `label(…, 2) === 'Krov 2'`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Roofs/SaveRoofTest.php tests/Feature/Roofs/RoofLabelerTest.php`

- [ ] **Step 3: Implementiraj** klase iz Interfaces po algoritmu (`php artisan make:request Roofs/StoreRoofRequest --no-interaction`; ostale `make:class`). Sada dopuni `RoofsFixtures::roofFromAssessment` (Task 4 Interfaces).

- [ ] **Step 4: Pokreni — PASS** (ista komanda), pa `php artisan test --compact tests/Feature/Roofs`.

- [ ] **Step 5: Commit** — `git add app/Services/SavedRoofs app/Http/Requests/Roofs app/Http/Controllers/Api/Roofs tests/Feature/Roofs && git commit -m "feat(roofs): save a roof from an assessment and start tracking it"`

---

### Task 6: Krov sačuvan poslije prijave

**Files:**
- Modify: `app/Http/Controllers/Auth/MagicLinkController.php` (`consume`)
- Test: `tests/Feature/Auth/MagicLinkConsumeTest.php` (novi testovi)

**Interfaces:**
- Consumes: `RoofFromAssessment::save`, `UnsavableAssessment` (Task 5); `issueLink(?string $assessmentId)` (Task 3); `RoofsFixtures::assessment` (Task 4).
- Produces: `MagicLinkController::consume(Request $request, string $token, MagicLinkBroker $broker, RoofFromAssessment $saver): Response` — poslije prijave, ako postoji query `assessment`: `Str::isUuid` i `save($user, $id)`; neispravan UUID, `ModelNotFoundException` ili `UnsavableAssessment` → `Log::warning('roofs.save_after_login_failed', [...])` i `Inertia::flash('warning', 'Prijava je uspjela, ali krov iz procjene nije sačuvan. Napravi procjenu ponovo.')`. Redirect je uvijek `roofs.index`.

- [ ] **Step 1: Napiši testove koji padaju** (`Queue::fake()`; `$this->seed(ParametersSeeder::class)`)
  - `it('saves the roof from the assessment in the link')` — `$a = RoofsFixtures::assessment()`; `get(issueLink(assessmentId: $a->id))` → `assertRedirect('/moj-krov')`; prijavljeni korisnik ima 1 krov sa `roof_id` procjene; `Queue::assertPushed(FetchHourlySeries::class, 1)`; `assertInertiaFlashMissing('warning')`.
  - `it('saves the roof even when the link is opened in another browser')` — `issueLink` pa `flushSession()` prije GET-a → isto kao gore.
  - `it('logs in but warns when the roof cannot be saved', ...)->with([...])` — URL sa `?assessment=abc`; sa nepostojećim UUID-om; sa procjenom `['inputs.polygon' => null]` → prijavljen, 0 krovova, `assertInertiaFlash('warning', 'Prijava je uspjela, ali krov iz procjene nije sačuvan. Napravi procjenu ponovo.')`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Auth/MagicLinkConsumeTest.php`
- [ ] **Step 3: Implementiraj** dopunu `consume` iz Interfaces.
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add app/Http/Controllers/Auth tests/Feature/Auth && git commit -m "feat(auth): save the pending roof after magic link login"`

---

### Task 7: Brisanje krova i naloga

**Files:**
- Create: `app/Services/SavedRoofs/AccountEraser.php`
- Modify: `app/Http/Controllers/Api/Roofs/RoofController.php` (`destroy`), `app/Http/Controllers/Api/Account/AccountController.php`
- Test: `tests/Feature/Roofs/DeleteRoofTest.php`, `tests/Feature/Auth/DeleteAccountTest.php`

**Interfaces:**
- Consumes: `RoofPolicy::delete` (Task 4), `RoofsFixtures` (Task 4, 5).
- Produces:
  - `RoofController::destroy(Request $request, string $roof): Response` — `findOrFail` preko vlasnika, `Gate::authorize('delete', …)`, `delete()`, 204.
  - `AccountEraser::erase(User $user): void` — u transakciji: `Assessment::whereIn('roof_id', $user->roofs()->select('id'))->delete()`, pa `$user->delete()`.
  - `AccountController::__invoke(Request $request, AccountEraser $eraser): Response` — korisnik sa `is_showcase` krovom → `abort(403, 'Nalog koji čuva krov sa naslovne strane se ne može obrisati.')`; inače `erase`, `Auth::guard('web')->logout()`, `invalidate`, `regenerateToken`, 204.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `Queue::fake()`, `Mail::fake()`, `$this->seed(ParametersSeeder::class)`)
  - `DeleteRoofTest`:
    - `it('deletes a roof with its series and keeps its assessment anonymous')` — krov iz procjene (`RoofsFixtures::roofFromAssessment`), 2 reda `hourly_series`, 1 `actual_production`, red u `calibrations` → `deleteJson("/api/roofs/{$id}")` 204; za taj `roof_id` 0 redova u sve tri tabele; procjena postoji sa `roof_id` `null`.
    - `it('does not delete another users roof')` — `actingAs($me)->deleteJson("/api/roofs/{$othersRoof->id}")` → 404; tuđi krov postoji.
    - `it('protects the showcase roof')` — `Roof::factory()->showcase()->for($user)` → 403, `json('message') === 'Krov sa naslovne strane se ne može obrisati.'`; krov postoji.
  - `DeleteAccountTest`:
    - `it('deletes the account and everything that belongs to it')` — korisnik sa krovom iz procjene, `hourly_series`, `actual_production`, `calibrations`, `DocumentPack::factory()` (njegov, nad tom procjenom) i tokenom (`MagicLinkBroker::send`); drugi korisnik sa svojim krovom; jedna anonimna procjena (`roof_id` `null`) → `deleteJson('/api/account')` 204; `assertGuest()`; `users` bez prvog korisnika; 0 njegovih krovova, serija, paketa, tokena; njegova procjena obrisana; krov drugog korisnika i anonimna procjena postoje.
    - `it('refuses to delete the account that holds the showcase roof')` — 403, `json('message') === 'Nalog koji čuva krov sa naslovne strane se ne može obrisati.'`; korisnik postoji, i dalje prijavljen.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Roofs/DeleteRoofTest.php tests/Feature/Auth/DeleteAccountTest.php`
- [ ] **Step 3: Implementiraj** iz Interfaces.
- [ ] **Step 4: Pokreni — PASS** (ista komanda), pa `php artisan test --compact tests/Feature/Auth tests/Feature/Roofs`.
- [ ] **Step 5: Commit** — `git add app/Services/SavedRoofs app/Http/Controllers/Api tests/Feature && git commit -m "feat(roofs): delete a roof or the whole account"`

---

### Task 8: Stranica `/prijava`

**Files:**
- Modify: `resources/js/pages/auth/login.tsx`
- Create: `resources/js/features/auth/{login-flow.tsx,pending-roof-card.tsx,continue-signed-in.ts}`
- Create: `resources/js/features/auth/login-hero-1440.jpg`, `login-hero-390.jpg` (kopije `docs/design/kadrovi/kadar-1-zora-1440.jpg` i `-390.jpg`)
- Test: `resources/js/features/auth/{login-flow.test.tsx,continue-signed-in.test.ts}`

**Interfaces:**
- Consumes: `apiPost`, `ApiError` (`@/lib/api`); `formatNumber` (`@/lib/format`); `useAssessmentStore` (`result: AssessResponse | null`); `MagicLinkResponse`, `RoofResponse` (`@/types/contracts`); Wayfinder `store` iz `@/actions/App/Http/Controllers/Auth/MagicLinkController` i `@/actions/App/Http/Controllers/Api/Roofs/RoofController`, `index`/`show` iz `@/routes/roofs`; shadcn `Button`, `Input`, `Label`.
- Produces:
  - `LoginFlow(props: { assessmentId: string | null; flashError: string | null }): JSX.Element` — korak `email` → `apiPost<MagicLinkResponse>(MagicLinkController.store.url(), { email, assessment_id: assessmentId })` → korak `sent`; odbrojavanje 60 s za „Pošalji ponovo"; „Promijeni email" vraća na `email` sa sačuvanom adresom.
  - `PendingRoofCard(props: { kwp: number; kwhYear: number }): JSX.Element`.
  - `continueSignedIn(assessmentId: string | null): Promise<string>` — bez `assessmentId` → `index.url()`; sa njim `apiPost<RoofResponse>(RoofController.store.url(), { assessment_id })` → `show.url(roof.id)`; greška → `index.url()`.
  - `pages/auth/login.tsx` (default export, komponenta `auth/login`): `assessmentId` iz query `assessment` (`usePage().url`), `flashError` = `usePage().flash.error ?? null`; `props.auth.user` postoji → `continueSignedIn(...)` u `useEffect` pa `router.visit(url)`; `<Head title="Prijava" />`; karta se vidi samo kad `result?.id === assessmentId` i `production.kwp.value`, `production.kwh_year.value` nisu `null`.

Tekst (tačno; dizajn `prijava-email-*`, `prijava-provjeri-email-*`):

| Mjesto | Tekst |
|---|---|
| naslov, korak `email` | Sačuvaj krov i prati proizvodnju |
| uvod | Upiši email i poslaćemo ti link za prijavu. Bez lozinke i bez naloga koji treba pamtiti. |
| polje / placeholder | Email adresa / ime@primjer.me |
| napomena i info okvir | Link važi 15 minuta i može se iskoristiti jednom. |
| dugme | Pošalji link za prijavu → |
| privatnost (oba koraka) | Na serveru čuvamo samo email, lokaciju krova i proizvodnju. Nalog i sve krovove možeš obrisati kad god hoćeš. |
| naslov, korak `sent` | Provjeri email |
| uvod, korak `sent` | Poslali smo link za prijavu na {email}. Otvori ga na ovom uređaju. |
| dugmad | Pošalji ponovo za {n} s / Pošalji ponovo · Promijeni email |
| pomoć | Nema poruke? Pogledaj neželjenu poštu. |
| 422 | `ApiError.message` ispod polja |
| 429 | Previše pokušaja. Sačekaj minut pa pokušaj ponovo. |
| ostale greške | Slanje nije uspjelo. Pokušaj ponovo za koji trenutak. |
| karta | KROV KOJI ČUVAŠ / Tvoj krov / {kwp} kWp · {kwhYear} kWh godišnje · PVGIS |

Izgled: od `lg` dvije kolone 50/50 — lijevo bijela površina, sadržaj širine 448 px, vertikalno centriran, lijevi razmak 96 px; desno `login-hero-1440.jpg` (`object-cover`, `aria-hidden`), karta dolje lijevo (pozadina `ink-900` 80 %, okvir `ink-700`, natpis mono sa razmakom slova). Ispod `lg`: slika u traci visine 150 px iznad forme (`login-hero-390.jpg`), bez karte. Kvadrat ikonice 48 px: korak `email` `sun-100`/`sun-700` (pismo), korak `sent` `success-soft`/`success` (pismo sa kvačicom). Naslov `font-display`; dugme `primary`, puna širina, visina 48 px; info okvir `ink-100`; ikonica štita uz napomenu o privatnosti. Fokus prvo na polje emaila; greška polja vezana `aria-describedby`, poruke greške `role="alert"`.

- [ ] **Step 1: Napiši testove koji padaju** (`vi.mock('@/lib/api', async (orig) => ({ ...(await orig()), apiPost: vi.fn() }))`; `vi.useFakeTimers()` gdje treba; jest-dom matcher-i, `cleanup` i jsdom dodaci dolaze iz `resources/js/test/setup.ts` Faze A — tok ne pravi svoje; greške se prave sa `new ApiError(status, message, errors)`)
  - `login-flow.test.tsx`:
    - `it('sends the email with the pending assessment and asks to check the inbox')` — `apiPost` vraća primjer `magic-link.json`; unos `ime@primjer.me`, klik „Pošalji link za prijavu" → `apiPost` pozvan sa `('/auth/magic-link', { email: 'ime@primjer.me', assessment_id: '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61' })`; vidi se „Provjeri email" i „Poslali smo link za prijavu na ime@primjer.me. Otvori ga na ovom uređaju."
    - `it('lets the user resend after 60 seconds')` — poslije slanja dugme „Pošalji ponovo za 60 s" je `disabled`; `vi.advanceTimersByTime(60_000)` → „Pošalji ponovo" omogućeno; klik → `apiPost` pozvan drugi put.
    - `it('goes back to the form with the same email')` — „Promijeni email" → polje ima `ime@primjer.me`.
    - `it('shows why sending failed', ...)` — `new ApiError(422, 'Polje email adresa mora biti ispravna email adresa.', { email: ['Polje email adresa mora biti ispravna email adresa.'] })` → ta poruka uz polje; 429 → „Previše pokušaja. Sačekaj minut pa pokušaj ponovo."; 500 → „Slanje nije uspjelo. Pokušaj ponovo za koji trenutak."
    - `it('shows an expired link message')` — `flashError` = „Link za prijavu je istekao ili je već iskorišćen. Pošalji novi." → `getByRole('alert')` ima taj tekst.
    - `it('describes the roof being saved')` — `<PendingRoofCard kwp={3.9} kwhYear={4994} />` → „3,9 kWp · 4.994 kWh godišnje · PVGIS".
  - `continue-signed-in.test.ts`:
    - bez `assessmentId` → `'/moj-krov'`, `apiPost` nije pozvan;
    - sa `assessmentId`, `apiPost` vraća `{ id: 7, … }` → poziv `('/api/roofs', { assessment_id })`, rezultat `'/moj-krov/7'`;
    - `apiPost` baca `ApiError` 422 → `'/moj-krov'`.

- [ ] **Step 2: Pokreni — FAIL** — `php artisan wayfinder:generate --with-form && npm run test -- resources/js/features/auth`
- [ ] **Step 3: Implementiraj** komponente, funkciju i stranicu iz Interfaces; kopiraj slike (`cp docs/design/kadrovi/kadar-1-zora-1440.jpg resources/js/features/auth/login-hero-1440.jpg`, isto za `-390`).
- [ ] **Step 4: Pokreni — PASS** — ista komanda; zatim `npm run types:check`, `npm run build`.
- [ ] **Step 5: Vizuelna provjera** — https://voltis-auth-roofs.test/prijava na 1440 i 390 px, oba koraka (drugi korak: `MAIL_MAILER=log`, pošalji formu) — uporedi sa `docs/design/export/prijava-email-{1440,390}.png` i `prijava-provjeri-email-{1440,390}.png`: raspored, tekst, boje tokena, fontovi. `php artisan test --compact --filter="serves every Inertia page"` → PASS.
- [ ] **Step 6: Commit** — `git add resources/js/pages/auth resources/js/features/auth && git commit -m "feat(auth): login page with magic link flow"`

---

### Task 9: Integracija i završna provjera

**Files:** – (provjera; ispravke samo u fajlovima toka; u `tests/Feature/Contract/` samo skidanje `->skip('tok: auth-roofs')`)

- [ ] **Step 1: Ugovorni testovi toka** — skini `->skip('tok: auth-roofs')` sa testova iz Task 1 Step 5 i pokreni ih: `php artisan test --compact tests/Feature/Contract` → PASS. Pripremu je napisala Faza A (B6): POST sa `Assessment::factory()->showcase()` (procjena je vezana za tuđi showcase krov, pa ide grana „kopija procjene" → 201), show/index/destroy/account sa krovom vlasnika. Test koji pada zbog pripreme, a ne zbog odgovora toka, se ne mijenja dalje od skidanja `skip`-a → `hc send t151 "tok auth-roofs: ugovorni test <ime> pada zbog pripreme: <razlog>; treba <minimalna izmjena>"` i čekaj.
- [ ] **Step 2: Cijeli put lokalno** — ako je `series` spojen u `main` (`git log main --merges --oneline | grep series`), prvo `git merge main`. Zatim:

```bash
php artisan migrate:fresh --seed
php artisan tinker --execute 'echo Tests\Feature\Roofs\RoofsFixtures::assessment()->id;'
```

Otvori `https://voltis-auth-roofs.test/prijava?assessment=<id>`, pošalji `ime@primjer.me`; `php artisan queue:work --stop-when-empty`; link pročitaj iz posljednje poruke u `storage/logs/laravel.log` (tekstualni dio; quoted-printable prelome sa `=` na kraju reda spoji) ili Herd alatom `mail` (`links`) → otvori ga → završava na `/moj-krov`. `psql -h 127.0.0.1 -d voltis_auth-roofs -Atc "select r.id, r.label, r.grid_cell from roofs r join users u on u.id = r.user_id where u.email = 'ime@primjer.me'"` → jedan red sa `42.4375_19.2875`. `php artisan queue:work --stop-when-empty` (posao `FetchHourlySeries`); sa spojenim `series`: `select count(*) from hourly_series where roof_id = <id>` > 0. Bez njega posao pada sa `NotImplemented` — u poruci orkestratoru „integracija sa series čeka".
- [ ] **Step 3: Cijeli paket** — `php artisan test --compact` → sve PASS ili SKIPPED.
- [ ] **Step 4: Stil i statika** — `vendor/bin/pint --dirty --format agent`, `vendor/bin/phpstan analyse`, `npm run types:check`, `npm run test`, `npm run build` → bez grešaka.
- [ ] **Step 5: Vlasništvo** — `git diff --name-only main...HEAD` → samo putanje iz Global Constraints; u `tests/Feature/Contract/` `git diff main...HEAD -- tests/Feature/Contract` pokazuje samo uklonjene `->skip('tok: auth-roofs')`.
- [ ] **Step 6: Commit** (ako su Step 1–4 nešto promijenili) — `git commit -am "chore(auth-roofs): unskip contract tests and final checks"`
- [ ] **Step 7: Javi** — `hc send t151 "tok auth-roofs: gotovo, stream/auth-roofs, magic link + /api/roofs* + /api/account + stranica /prijava; krov se čuva iz assessment_id; integracija sa series <provjerena|čeka>"`.

---

## Prilog A — sadržaj primjera (usvojen u Fazi A Task 9)

`magic-link.json`:

```json
{ "message": "Poslali smo link za prijavu na ime@primjer.me.", "email": "ime@primjer.me", "expires_at": "2026-12-04T10:00:49Z" }
```

`roof.request.json`:

```json
{ "assessment_id": "0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61" }
```

Vrijednosti su stvarni ishod (B5): krov 2090/144 sačuvan iz procjene po `assess.request.json` (korisnik nije dirao nagib ni stranu krova) odmah poslije čuvanja — slojevi serija još nijesu povučeni (`*_fetched_at` `null`), kalibracija ne postoji.

`roof.json` (krov 2090/144; brojevi iz `real-data.json`):

```jsonc
{
  "id": 8,
  "label": "Parcela 2090/144, Podgorica",
  "roof_type": "gable",
  "building_type": "house",
  "geometry": { "type": "Polygon", "coordinates": [/* roof.outline_lonlat iz real-data.json, zatvoren prsten */] },
  "centroid": [42.43226, 19.27724],
  "grid_cell": "42.4375_19.2875",
  "area_m2": { "value": 159.93, "unit": "m²", "src": "voltis" },
  "tilt_deg": { "value": 30, "src": "param:default_tilt_sloped" },
  "aspect_deg": { "value": 55, "src": "voltis" },
  "kwp": { "value": 3.9, "unit": "kWp", "src": "rules" },
  "connection_kw": 11,
  "phases": 3,
  "has_discount": false,
  "forecast_fetched_at": null,
  "satellite_fetched_at": null,
  "created_at": "2026-12-04T09:50:00Z",
  "assessment": {
    "id": "0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61",
    "kwh_year": { "value": 4994, "unit": "kWh", "src": "pvgis" },
    "specific_yield": { "value": 1280.4, "unit": "kWh/kWp", "src": "pvgis" },
    "fetched_at": "2026-12-04T09:45:49Z"
  },
  "calibration": { "k": { "value": null, "src": "voltis" }, "computed_at": null },
  "sources": { /* Sources::info za: voltis, param:default_tilt_sloped, rules, pvgis */ }
}
```

`assessment` je `null` za krov bez procjene (demo krovovi); TS tip: `RoofResponse['assessment']: {…} | null`. `connection_kw` i `phases` su goli brojevi (unos korisnika prepisan iz procjene, Global Constraints). `forecast_fetched_at`/`satellite_fetched_at` dobijaju vrijeme kad `FetchHourlySeries` upiše prvi sloj; `null` u primjeru dozvoljava i vrijeme. Puni blok kalibracije (dani unosa, granice `k`, odstupanja) je u `daily.json` toka `monitoring-api`, ne ovdje.

`roofs.json`:

```jsonc
{
  "roofs": [
    {
      "id": 8,
      "label": "Parcela 2090/144, Podgorica",
      "roof_type": "gable",
      "centroid": [42.43226, 19.27724],
      "tilt_deg": { "value": 30, "src": "param:default_tilt_sloped" },
      "aspect_deg": { "value": 55, "src": "voltis" },
      "kwp": { "value": 3.9, "unit": "kWp", "src": "rules" },
      "kwh_year": { "value": 4994, "unit": "kWh", "src": "pvgis" },
      "forecast_fetched_at": null,
      "satellite_fetched_at": null,
      "created_at": "2026-12-04T09:50:00Z"
    },
    {
      "id": 9,
      "label": "Skupština Crne Gore, Podgorica",
      "roof_type": "flat",
      "centroid": [42.43988, 19.26045],
      "tilt_deg": { "value": 0, "src": "voltis" },
      "aspect_deg": { "value": 0, "src": "voltis" },
      "kwp": { "value": 10, "unit": "kWp", "src": "voltis" },
      "kwh_year": null,
      "forecast_fetched_at": null,
      "satellite_fetched_at": null,
      "created_at": "2026-12-01T08:00:00Z"
    }
  ],
  "sources": { /* kao u roof.json, za ključeve iz liste */ }
}
```

Drugi element je krov bez procjene (demo krov 1 iz seed-a, dizajn spec §9): `kwh_year` je `null`, `forecast_fetched_at`/`satellite_fetched_at` su `null` (odluka N1: krovovi iz testa ovog toka su bez procjene i bez povlačenja, pa po pravilu helpera `null` u odgovoru prolazi samo gdje je u primjeru `null`), a izvori nagiba, strane i snage `voltis`. Stoji u primjeru jer po pravilu helpera svaki element niza u odgovoru mora odgovarati obliku bar jednog elementa primjera; prvi element ostaje krov 2090/144 (`id` 8), pa testovi koji uzimaju `roofs[0]` ne mijenjaju vrijednosti.
