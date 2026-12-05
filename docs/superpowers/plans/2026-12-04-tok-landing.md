# Tok `landing` — 3D priča na skrol i `GET /api/public/showcase` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Napraviti početnu stranicu `/` kao 3D priču u 7 poglavlja (scena kuće, poglavlja 1–6; stvarna Crna Gora, poglavlje 7) i javni endpoint `GET /api/public/showcase` sa stvarnim dnevnim brojevima krova 2090/144, tako da svaki broj na landingu dolazi iz baze ili `parameters` sa izvorom, a stranica radi i bez WebGL-a.

**Architecture:** Backend: `ShowcaseController` (invokable) vraća keširan (15 min) niz koji pravi `ShowcaseData` iz `roofs` (`is_showcase`), `hourly_series`, `actual_production`, posljednje procjene (`kwh_year`, `economics.co2_kg_year`) i `parameters`; ne zove servise drugih tokova. Frontend: stranica `landing/index` drži DOM priču (700vh, zakačen kadar, 7 `<section>`-a, navigacija, chat dugme) i jednim `MotionValue` napretkom skrola pokreće dva lijeno učitana platna: scenu kuće (R3F, pogl. 1–6) i Crnu Goru (R3F, pogl. 7). Sva računica koja odlučuje (opsezi poglavlja, kamera, sunce, nebo, strane krova, let panela, grafikon, stanja papira, teren) je u čistim funkcijama u `features/landing/lib/` sa vitest testovima; 3D komponente ih samo primjenjuju. Bez WebGL-a, uz `prefers-reduced-motion` ili na slabom uređaju ista DOM poglavlja stoje jedno ispod drugog sa statičnim slikama renderovanim iz naše scene.

**Tech Stack:** PHP 8.4, Laravel 13, Pest 5, PostgreSQL 18; React 19, TypeScript, Inertia 3, Tailwind v4, `three` + `@react-three/fiber` + `@react-three/drei`, `three/addons` (postprocessing za pogl. 7), `motion` (`useScroll`, `useSpring`, `cubicBezier`), zustand, vitest + jsdom + `@testing-library/react`, Wayfinder; Node 24 (skripte u TS bez build koraka), headless Chrome i `cwebp` (statične slike).

**Spec:** `docs/superpowers/specs/2026-12-04-voltis-design.md` §1 (atribucija eMape), §6.1, §11, §12.2, §13; `docs/SPEC.md` §0, §6.1, §6.5, §8, §12.3, §15 (NFR-1, NFR-3, NFR-9), §18; `docs/design/MOTION.md` (cijeli §1, §2, §4–§9 — obavezno čitati uz svaki zadatak sa scenom); `docs/design/export/landing-*.png`, `docs/design/kadrovi/*`, `docs/design/prototypes/{landing-scene,montenegro}.html`, `docs/design/tokens.json`, `docs/design/data/real-data.json`, `docs/design/ASSETS.md`; plan Faze A `docs/superpowers/plans/2026-12-04-faza-a-temelj.md` (Task 4–7, 9, 10).

## Zahtjev za izmjenu ugovora — riješeno

Sva tri zahtjeva ispod orkestrator je usvojio i upisao u Fazu A (commit `822f372`); tok ih ne mijenja, samo koristi. `resources/js/fixtures/showcase.json` i `ShowcaseResponse` iz Faze A su izvor istine; primjer ispod je ono što je usvojeno. Ranije usvojeno (commit `894b3e8`, `d08828d`): parametri `orientation_yield_{south,southeast,east,north}_30` (Task 6), kolona `roofs.label` i `RoofFactory::showcase()` sa `label = 'Podgorica, kod ugla Dositeja Obradovića i Aerodromske'`; showcase krov je uvijek `roofs.is_showcase` (ne `.env`).

Poslije pregleda (`docs/superpowers/plans/review/2026-12-04-odluke.md`, red `landing`) prepisano je u zahtjevima ispod: CO₂ se čita iz `assessments.economics` umjesto iz `Co2Calculator` (M7), priprema ugovornog testa ne zamjenjuje kalkulator, a `sources` u primjeru nabraja stvarne ključeve. Faza A uzima primjer i pripremu odavde.

1. **Oblik `GET /api/public/showcase` i njegov ugovorni test (Faza A Task 9 Step 2–3, Task 10).** Faza A pravi `resources/js/fixtures/showcase.json` i `ShowcaseResponse` „iz `real-data.json`", ali oblik nije zapisan, a landing treba više od dnevnih zbirova: procente strana krova (pogl. 3), brojeve u oblačiću panela (pogl. 4), CO₂ i rok CEDIS-a (pogl. 6) — svaki sa izvorom. Minimalno: primjer i tip tačno ovako (vrijednosti iz `real-data.json`; `days` = posljednjih 7 lokalnih dana i sjutra, dizajn spec §12.2):

   ```jsonc
   {
     "roof": { "label": "Podgorica, kod ugla Dositeja Obradovića i Aerodromske", "system_kw": { "value": 3.9, "unit": "kW", "src": "rules" } },
     "refreshed": { "forecast": "2026-12-04T09:45:49Z", "satellite": "2026-12-04T09:45:49Z" },
     "days": [
       { "day": "2026-11-28", "expected_kwh": 2.95,  "measured_kwh": 1.83,  "measured_partial": false, "actual_kwh": null },
       { "day": "2026-11-29", "expected_kwh": 10.16, "measured_kwh": 6.66,  "measured_partial": false, "actual_kwh": null },
       { "day": "2026-11-30", "expected_kwh": 10.86, "measured_kwh": 11.72, "measured_partial": false, "actual_kwh": null },
       { "day": "2026-12-01", "expected_kwh": 11.58, "measured_kwh": 12.06, "measured_partial": false, "actual_kwh": null },
       { "day": "2026-12-02", "expected_kwh": 11.39, "measured_kwh": 12.01, "measured_partial": false, "actual_kwh": null },
       { "day": "2026-12-03", "expected_kwh": 10.84, "measured_kwh": 11.8,  "measured_partial": false, "actual_kwh": null },
       { "day": "2026-12-04", "expected_kwh": 9.95,  "measured_kwh": 1.69,  "measured_partial": true,  "actual_kwh": null },
       { "day": "2026-12-05", "expected_kwh": 10.72, "measured_kwh": null,  "measured_partial": false, "actual_kwh": null }
     ],
     "orientation": [
       { "side": "south",     "yield": { "value": 1402, "unit": "kWh/kWp", "src": "param:orientation_yield_south_30" } },
       { "side": "southeast", "yield": { "value": 1325, "unit": "kWh/kWp", "src": "param:orientation_yield_southeast_30" } },
       { "side": "east",      "yield": { "value": 1123, "unit": "kWh/kWp", "src": "param:orientation_yield_east_30" } },
       { "side": "north",     "yield": { "value": 767,  "unit": "kWh/kWp", "src": "param:orientation_yield_north_30" } }
     ],
     "yearly": {
       "kwh_year":    { "value": 4994, "unit": "kWh", "src": "pvgis" },
       "co2_kg_year": { "value": 3691, "unit": "kg",  "src": "param:emission_factor_ifi" },
       "fetched_at": "2026-12-04T09:45:49Z"
     },
     "facts": {
       "system_loss":         { "value": 0.14, "unit": "fraction", "src": "param:system_loss" },
       "panel_wp_per_m2":     { "value": 225,  "unit": "Wp/m²",    "src": "param:panel_wp_per_m2" },
       "emission_factor":     { "value": 0.739, "unit": "kg/kWh",  "src": "param:emission_factor_ifi" },
       "neighbor_radius":     { "value": 150,  "unit": "m",        "src": "param:neighbor_radius" },
       "simplified_max_kw":   { "value": 16,   "unit": "kW",       "src": "param:simplified_max_kw" },
       "cedis_decision_days": { "value": 30,   "unit": "days",     "src": "param:cedis_decision_days" }
     },
     "sources": {
       // tačno ovih 18 ključeva, sortirano; vrijednost svakog = Sources::info(<ključ>) poslije ParametersSeeder-a
       // (Faza A ih ispisuje iz koda, ne ručno); poslije odluke P1 nijedan od njih nema "needs_source": true
       "law:153-dev": { "label": "…", "url": "…", "date": "…", "needs_source": false },
       "law:oie": { … }, "open-meteo-forecast": { … }, "open-meteo-satellite": { … }, "overture": { … },
       "param:cedis_decision_days": { … }, "param:emission_factor_ifi": { … }, "param:neighbor_radius": { … },
       "param:orientation_yield_east_30": { … }, "param:orientation_yield_north_30": { … },
       "param:orientation_yield_south_30": { … }, "param:orientation_yield_southeast_30": { … },
       "param:panel_wp_per_m2": { … }, "param:simplified_max_kw": { … }, "param:system_loss": { … },
       "pvgis": { … }, "rules": { … }, "user": { … }
     }
   }
   ```

   ```ts
   type ShowcaseSide = 'south' | 'southeast' | 'east' | 'north';
   type ShowcaseDay = { day: string; expected_kwh: number | null; measured_kwh: number | null; measured_partial: boolean; actual_kwh: number | null };
   type ShowcaseResponse = {
     roof: { label: string | null; system_kw: Sourced<number> };
     refreshed: { forecast: string | null; satellite: string | null };
     days: ShowcaseDay[];                                            // tačno 8
     orientation: { side: ShowcaseSide; yield: Sourced<number | null> }[]; // tačno 4, ovim redom
     yearly: { kwh_year: Sourced<number | null>; co2_kg_year: Sourced<number | null>; fetched_at: string | null };
     facts: Record<'system_loss' | 'panel_wp_per_m2' | 'emission_factor' | 'neighbor_radius' | 'simplified_max_kw' | 'cedis_decision_days', Sourced<number | null>>;
     sources: Record<string, SourceInfo>;
   };
   ```

   Tip je nullable za svako polje koje endpoint može vratiti kao `null`: `roof.label`, `refreshed.*`, `days[].expected_kwh`/`measured_kwh`/`actual_kwh`, `orientation[].yield.value`, `yearly.kwh_year.value`/`co2_kg_year.value`/`fetched_at`, `facts.*.value` i `SourceInfo.url`/`date`. Jedino `roof.system_kw.value` nije, jer je `roofs.kwp` NOT NULL. Faza A prepisuje tip tačno ovako.

   Nizovi u primjeru i pravilo helpera (svaki element niza u odgovoru odgovara obliku bar jednog elementa primjera; `null` u odgovoru samo gdje je primjer `null`): `days` ima dan sa `measured_kwh: null` (5.12.) i dan u toku (4.12., `measured_partial: true`), a `actual_kwh` je svuda `null` (dozvoljava broj). Primjer ostaje stvaran (svih 8 `expected_kwh` i 4 `yield` su brojevi), jer ga koriste testovi landinga (procenti strana, 8 tačaka grafikona), a ugovorni test pravi tačno stanje ispod, u kojem se `expected_kwh: null` i `yield.value: null` ne javljaju.

   Ugovorni test za `/api/public/showcase` (Faza A Task 9 Step 3) prije poziva pravi stanje kao u primjeru (svaka vrijednost koja u primjeru nije `null` mora postojati i u odgovoru):
   - `travelTo('2026-12-04T10:00:00Z')`, `$this->seed(ParametersSeeder::class)`;
   - `$roof = Roof::factory()->showcase()->create(['forecast_fetched_at' => '2026-12-04T09:45:49Z', 'satellite_fetched_at' => '2026-12-04T09:45:49Z'])`;
   - `Assessment::factory()->showcase()->create(['roof_id' => $roof->id])` (`roof_id` u `create`, ne `for()`, da stanje ne napravi drugi showcase krov) — `kwh_year 4994` i `economics.co2_kg_year` iz `real-data.json`, isto kao seed;
   - `hourly_series` za lokalne dane 28.11.–5.12.: red za svaki lokalni sat (`ts` = kraj sata u UTC), dnevni `expected_kwh`/`measured_kwh` iz `real-data.json` `monitoring.daily` u satu koji se završava u 10:00 lokalno, `0.0` u ostalim satima; 4.12. `kwh_measured` samo u prvih 11 sati, 5.12. `kwh_measured` `null`.

   `Co2Calculator` se ne zamjenjuje: landing ga ne zove. CO₂ i faktor uvijek dolaze iz API-ja (parametar `emission_factor_ifi` i `assessments.economics`), nikad iz koda landinga.

2. **Izvori zakona u `Sources::info` (Faza A Task 5).** Pogl. 4 tvrdi „Obračun je jednom godišnje, 1. aprila" (Zakon o OIE čl. 63, 68), a nijedan postojeći ključ izvora nije taj zakon kao cjelina. Minimalno: `Sources::info('law:oie')` → `{label: "Zakon o korišćenju energije iz obnovljivih izvora (Sl. list CG 82/24)", url: <SPEC §21>, date: "2024", needs_source: false}`. Usvojeno uz `law:153-dev` (CEDIS Procedura 153-DEV v1) i `law:izgradnja`; landing koristi `law:oie` (pogl. 4) i `law:153-dev` (kartica CEDIS-a u pogl. 6).

3. **Procjena showcase krova u seed-u (Faza A Task 6).** Procjene showcase krova nema dok neko ne pokrene `pvgis-assess`, pa landing nema godišnju proizvodnju za CO₂ (odluka tima §13). Minimalno: samo `DemoRoofsSeeder` (ne `RoofFactory::showcase()`, da testovi drugih tokova ne dobiju neočekivane redove) upiše jedan `assessments` red za showcase krov iz `real-data.json` (`kwh_year 4994`, `kwh_month`, `specific_yield 1280.4`, `kwp 3.9`, `tilt_deg 30`, `aspect_deg 55` (metoda SPEC §6.1, odluka N6), `fetched_at 2026-12-04T09:45:49Z`, `source_version "pvgis-5.3 (seed)"`, `inputs` u obliku `AssessRequest`, `horizon`, `economics` sa CO₂ po parametru `emission_factor_ifi`, ostale jsonb kolone iz istog fajla). `RefreshAssessments` ga kasnije obnavlja. Usvojeno tako; oblik kolone `economics` je onaj iz plana `pvgis-assess` (`co2_kg_year` = `Sourced` sa `src 'param:emission_factor_ifi'`, `unit 'kg'`), a isti red daje `AssessmentFactory::showcase()`.

## Odluke ovog plana

- **7 dana, ne 14.** Okvir Landing 5 piše „posljednjih 14 dana", a dizajn spec §12.2 kaže 7; važi spec. Podnaslov grafikona: „koliko struje dnevno, kWh · posljednjih 7 dana i sjutra".
- **CO₂ po odluci P1 (§13; faktor 0,739 kg/kWh, IFI v3.2, zamjenjuje 0,83 iz odluke tima od 4.12.):** umjesto kartice „nepotvrđeno" iz okvira Landing 6 prikazuje se jedna vrijednost (`yearly.co2_kg_year`) sa izvorom `param:emission_factor_ifi`; „nepotvrđeno" samo ako faktor ima `needs_source = true`. API čita CO₂ iz `economics.co2_kg_year` posljednje procjene showcase krova (izračunao ga je `pvgis-assess` ili seed) i ne zove `Co2Calculator`, pa landing ne zavisi od toka `economics`. Vrijednost faktora uvijek dolazi iz parametra `emission_factor_ifi`; nijedan broj CO₂ ni faktora nije u kodu landinga, a testovi ga uzimaju iz parametra ili fixture-a.
- **Sat → lokalni dan po sredini sata:** `ts` je kraj sata (Open-Meteo), pa red pripada lokalnom danu (`Europe/Podgorica`) trenutka `ts − 30 min`. Isto pravilo koristi `monitoring-api` za `/daily`.
- **Nepotpun dan kao u `/daily`:** sloj (`expected`, `measured`) je potpun kad ima vrijednost u svakom satu lokalnog dana (23/24/25 sati). Nepotpun prošli dan i sjutra → `null`, nikad djelimičan zbir kao cio dan. Jedino današnje izmjereno je zbir do sada, sa `measured_partial: true`. Isto pravilo ima `monitoring-api` (`DailyReport`), pa primjer krova na landingu i na Moj krov pokazuje iste brojeve.
- **„Osvježeno u HH:MM"** pokazuje stariji od dva sloja (`forecast`, `satellite`), da nikad ne precijeni svježinu. Prag i format kao `monitoring-ui`: zastarjelo je kad je stariji sloj stariji od 120 min (tačno 120 min još nije; posao radi svaki sat, NFR-1), konstanta `STALE_AFTER_MINUTES = 120` u `lib/showcase-view.ts`; datum `d.M.` bez razmaka („3.12.") iz `formatDayMonth` Faze A (odluka N8), kao oznake grafikona i okvir Landing 5.
- **Naziv krova** je `roofs.label` showcase krova (u primjeru „Podgorica, kod ugla Dositeja Obradovića i Aerodromske"), ne „Krov na parceli 2090/144" iz okvira Landing 5; bez naziva kartica piše „Primjer krova".
- **`ShowcaseData`** živi u `app/Http/Controllers/Api/Landing/` jer je to jedini PHP folder toka.
- **Chat:** landing ima plutajuće dugme i animiran omotač (MOTION §2.10); sadržaj `<ChatPanel variant="hero">` je tok `chat`.
- **Grafikon pogl. 5 je naš SVG**, ne Recharts: `pathLength` je vezan za napredak skrola (MOTION §2.7), a tačaka je 8.
- **Teksture su WebP** (`cwebp` postoji; `toktx`/`basisu` ne, a nove zavisnosti ne smiju): 1024 px desktop, 512 px telefon, ukupno ≤ 1,5 MB. **Okruženje** je drei `<Environment>` sa `<Lightformer>`-ima umjesto HDRI fajla (0 KB). **Sjaj u sceni kuće** su emisioni materijali + aditivni „halo" sprajtovi (platno je providno, a `@react-three/postprocessing` nije instaliran); pogl. 7 ima neprovidno platno i `UnrealBloomPass(0.5, 0.7, 0.9)` iz `three/addons`.
- **Teren Crne Gore** pravi skripta jednom (25 AWS terrarium pločica z = 9 → jedna PNG 1280 × 1280) i rezultat se commituje u `public/landing/`; pregledač nikad ne zove AWS.
- **Statične slike** (bez WebGL-a, reduced motion, slab uređaj) se snimaju iz naše scene: režim `/?still=N` + headless Chrome + `cwebp`, ≤ 120 KB po slici.
- Skripte su TypeScript fajlovi u `resources/js/features/landing/scripts/` koje Node 24 pokreće direktno (`node <fajl>.ts`); svaka je jedan fajl (bez relativnih uvoza), izvozi čiste funkcije za vitest, a `main()` radi samo kad je fajl pokrenut.

## Global Constraints

- Tok mijenja samo: `resources/js/pages/landing/`, `resources/js/features/landing/`, `public/landing/`, `app/Http/Controllers/Api/Landing/`, `routes/api/showcase.php`, `docs/design/ASSETS.md`, `tests/Feature/Landing/`; na kraju samo skida `->skip('tok: landing')` sa svojih ugovornih testova. Sve ostalo (layout, `chat-panel.tsx`, `source-badge.tsx`, `lib/api.ts`, `lib/format.ts`, `stores/`, `types/contracts.ts`, `fixtures/`, `app.css`, modeli, `app/Support`, seed-ovi, `composer.json`, `package.json`) samo čita; potrebna izmjena → `hc send t151`.
- Bez novih npm/Composer paketa. Dozvoljeno: `three` (i `three/addons`), `@react-three/fiber`, `@react-three/drei`, `motion`, `zustand`, `date-fns`, shadcn komponente iz Faze A.
- Tekst na crnogorskom, latinica, ijekavica, **bez stručnih izraza**: nikad „azimut", „nagib", „kWp", „kWh/kWp", „neto mjerenje", „kalibracija"; „kWh" samo kao jedinica uz obične riječi („koliko struje dnevno, kWh"); snaga se piše „sistem od 3,9 kW". Kod, imena i komentari na engleskom.
- „Nema konstanti u kodu" i „nema izmišljenih vrijednosti": svaki broj koji landing prikazuje dolazi iz `/api/public/showcase` (i ima `<SourceBadge>`); dok se učitava — skelet; kad ne stigne — poruka, nikad rezervni broj (prototip ima `PCT = {jug: 100, …}` — **ne prepisivati**). Izuzetak su stilizovane vrijednosti scene iz MOTION-a (kamera, putanja sunca, vremenska traka 06:00–18:00) — to nijesu podaci.
- Ušteda u eurima se ne prikazuje na landingu (dizajn spec §12.2).
- Pregledač zove samo `/api/public/showcase` (preko `apiGet` iz `@/lib/api` i Wayfinder rute `api.public.showcase`) i statične fajlove iz `public/landing/`. Bez Google servisa.
- Brojevi kroz `formatNumber` iz `@/lib/format` (`sr-Latn-ME`: 3.691; 3,9). Vrijeme u API-ju je UTC (`Y-m-d\TH:i:s\Z`); lokalni dan i prikaz vremena po `config('voltis.timezone')` / `Europe/Podgorica`.
- Animira se samo `opacity`, `transform`, `pathLength`; trajanja i krive iz CSS varijabli tokena (`--ease-out`, `--ease-in-out`, `--duration-*`). Mete dodira ≥ 44 × 44 px.
- Budžet (MOTION §7): JS za prvi prikaz ≤ 170 KB gzip; 3D dio lijeno, ≤ 250 KB gzip; 3D resursi ≤ 1,5 MB; statična slika ≤ 120 KB; scena kuće ≤ 80.000 trouglova i ≤ 60 poziva crtanja; `frameloop="demand"`; CLS 0.
- Samo CC0 resursi (Poly Haven, ambientCG, Kenney), upisani u `docs/design/ASSETS.md` **prije** nego fajl uđe u repo.
- Nijedan test ne izlazi na mrežu (`Http::preventStrayRequests()` globalno). vitest radi u jsdom-u bez WebGL-a: R3F komponente se ne renderuju u testovima (`vi.mock` lijenog platna), sva odlučujuća logika je u `features/landing/lib/` i testira se direktno.
- vitest setup Faze A (`resources/js/test/setup.ts`) daje jest-dom matcher-e, `cleanup` poslije svakog testa i jsdom dodatke (`ResizeObserver`, `IntersectionObserver`, `matchMedia`, pointer capture, `scrollIntoView`). Tok ih ne pravi sam; test koji treba drugačiji odgovor prepisuje ga lokalno (`vi.spyOn(window, 'matchMedia')`). `useChatStore` se prije svakog testa vraća sa `useChatStore.getState().reset()` (`open: false`).
- Ciljni izgled: okviri `docs/design/export/landing-*-1440.png` i `-390.png` (DOM) i kadrovi `docs/design/kadrovi/` (scena); ponašanje: MOTION.md; gdje se razlikuju u ponašanju, važi MOTION.

## Review Focus

1. **Sat oko lokalne ponoći i sesija baze van UTC-a** — red sa `ts 2026-12-02T23:00Z` je sat 23–24 h 2. 12. po lokalnom vremenu, a sa `ts 2026-12-03T00:00Z` sat 00–01 h 3. 12.; zbir ne smije zavisiti od `TimeZone` sesije Postgres-a. → test u Task 2.
2. **API ne odgovori ili kasni** — nijedan procenat, kWh ni kg ne smije se pojaviti iz koda; pogl. 3 i 5 pokazuju skelet pa poruku sa „Pokušaj ponovo", kuća se i dalje okreće. → testovi u Task 7 i Task 9.
3. **Telefon, pogl. 3: prevlačenje preko platna** ne smije blokirati vertikalni skrol — kuća se okreće tek kad je pokret pretežno vodoravan (|dx| > |dy| i |dx| > 6 px), uz `touch-action: pan-y`. → test u Task 7.
4. **Bez WebGL-a, uz reduced motion ili na slabom uređaju** — svih 7 poglavlja sa naslovima, tekstom, dugmadima i kontrolama pogl. 3 mora raditi; platno se ne učitava. → testovi u Task 4 i Task 12.
5. **Dan u toku i nepotpuni dani** — današnje izmjereno je zbir do sada; ne smije izgledati kao pad proizvodnje: šuplja tačka i tačkasta spojnica, ne dio pune linije. Prošli dan ili sjutra sa slojem kojem fali sat je `null` (prekid linije), kao u `/daily`. → testovi u Task 2 i Task 9.

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera, bez commita)

- [ ] **Step 1: Faza A i grana** — `git merge-base --is-ancestor faza-a HEAD && echo ok` → `ok`; `git branch --show-current` → `stream/landing`; `grep DB_DATABASE .env .env.testing` → `voltis_landing` i `voltis_landing_testing`.
- [ ] **Step 2: Ugovori koje tok koristi postoje**

```bash
ls app/Http/Controllers/Api/Landing/ShowcaseController.php routes/api/showcase.php \
   resources/js/pages/landing/index.tsx resources/js/fixtures/showcase.json \
   resources/js/components/{chat-panel,source-badge}.tsx resources/js/layouts/landing-layout.tsx \
   resources/js/lib/{api,format}.ts resources/js/stores/chat.ts tests/Support/Contract.php \
   app/Support/{Parameters,Sources,Sourced}.php resources/js/test/setup.ts
grep -n "ShowcaseResponse" resources/js/types/contracts.ts
grep -n "function showcase" database/factories/{RoofFactory,AssessmentFactory}.php
php artisan route:list --name=api.public.showcase
php artisan wayfinder:generate && ls resources/js/routes/api/public/
```

Expected: sve postoji; ruta `GET api/public/showcase` sa `throttle:showcase`; `psql -h 127.0.0.1 -d voltis_landing -Atc "select key, value from parameters where key in ('orientation_yield_south_30','orientation_yield_southeast_30','orientation_yield_east_30','orientation_yield_north_30') order by key"` → 4 reda (1123, 767, 1402, 1325); `psql -h 127.0.0.1 -d voltis_landing -Atc "select label from roofs where is_showcase"` → jedan red. Ako se `showcase.json`/`ShowcaseResponse` razlikuju od zahtjeva 1 → `hc send t151 "tok landing: ugovor <šta> se razlikuje od plana"` i čekaj odluku. `php artisan tinker --execute 'echo json_encode([App\Support\Sources::info("law:oie")["label"], App\Support\Sources::info("law:153-dev")["label"]]);'` → dva naziva (zahtjev 2); `psql -h 127.0.0.1 -d voltis_landing -Atc "select a.kwh_year, a.economics->'co2_kg_year'->>'src', a.economics->'co2_kg_year'->>'value' from assessments a join roofs r on r.id = a.roof_id where r.is_showcase"` → `4994|param:emission_factor_ifi|<broj>` (zahtjev 3). Ako nešto od toga fali → `hc send t151 "tok landing: Faza A nema <šta>"` i čekaj.
- [ ] **Step 3: Kako stranica bira layout** — `grep -n "layout" resources/js/app.tsx resources/js/pages/landing/index.tsx`; zapiši mehanizam (Task 4 ga zadržava).
- [ ] **Step 4: Testovi Faze A prolaze** — `php artisan migrate:fresh --seed && php artisan test --compact` → PASS ili SKIPPED; `npm run test && npm run types:check` → prolaze.
- [ ] **Step 5: Alati i sajt** — `node -v` → `v24.*`; `which cwebp` → putanja; `ls "/Applications/Google Chrome.app"`; `curl -sk -o /dev/null -w '%{http_code}' https://voltis-landing.test/` → `200`.
- [ ] **Step 6: Zapiši za Task 13** — `grep -rn "tok: landing" tests` (ugovorni testovi sa `skip`).

---

### Task 2: API — dnevni zbirovi showcase krova

**Files:**
- Create: `app/Http/Controllers/Api/Landing/ShowcaseData.php`
- Modify: `app/Http/Controllers/Api/Landing/ShowcaseController.php`
- Create: `tests/Feature/Landing/ShowcaseFixtures.php`
- Test: `tests/Feature/Landing/ShowcaseDaysTest.php`

**Interfaces:**
- Consumes: `App\Models\Roof` (`label`, `kwp`, `is_showcase`, `forecast_fetched_at`, `satellite_fetched_at`), `RoofFactory::showcase()`, tabele `hourly_series` (`roof_id, ts, kwh_expected, kwh_measured, updated_at`), `actual_production` (`roof_id, day, kwh, source, created_at`), `App\Support\Sourced::of(mixed $value, string $src, ?string $unit = null): array`, `config('voltis.timezone')`.
- Produces:
  - `ShowcaseData::build(CarbonImmutable $now): ?array` — `null` kad nema krova sa `is_showcase`; inače niz oblika `ShowcaseResponse` (zahtjev 1). U ovom zadatku: `roof`, `refreshed`, `days`; ostali ključevi u Task 3.
  - `ShowcaseController::__invoke(ShowcaseData $data): JsonResponse` — 200 sa nizom; 404 `{"message": "Primjer krova trenutno nije dostupan."}`.
  - `Tests\Feature\Landing\ShowcaseFixtures`: `REAL_DAILY` (`list<array{0: string, 1: float, 2: ?float}>` — 11-27 … 12-05 iz `real-data.json` `monitoring.daily`), `seedDay(Roof $roof, string $localDay, ?float $expected, ?float $measured, ?int $measuredHours = null): void` — jedan red po lokalnom satu dana (`ts` = kraj sata u UTC); cijela vrijednost u satu koji se završava u 10:00 lokalno, ostali sati `0.0`; `measuredHours` = koliko prvih sati ima `kwh_measured` (ostali `null`; podrazumijevano svi); `null` vrijednost → kolona `null` u svim satima.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `$this->travelTo(CarbonImmutable::parse('2026-12-04T10:00:00Z'))`)

```php
it('returns the last seven local days and tomorrow', function () {
    $roof = Roof::factory()->showcase()->create();
    foreach (ShowcaseFixtures::REAL_DAILY as [$day, $expected, $measured]) {
        ShowcaseFixtures::seedDay($roof, $day, $expected, $measured, $day === '2026-12-04' ? 11 : null);
    }

    $days = $this->getJson('/api/public/showcase')->assertOk()->json('days');

    expect(array_column($days, 'day'))->toBe(['2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05'])
        ->and($days[5]['expected_kwh'])->toEqualWithDelta(10.84, 0.001)
        ->and($days[5]['measured_kwh'])->toEqualWithDelta(11.8, 0.001)
        ->and($days[5]['measured_partial'])->toBeFalse()
        ->and($days[6]['measured_kwh'])->toEqualWithDelta(1.69, 0.001)
        ->and($days[6]['measured_partial'])->toBeTrue()
        ->and($days[7]['expected_kwh'])->toEqualWithDelta(10.72, 0.001)
        ->and($days[7]['measured_kwh'])->toBeNull()
        ->and($days[7]['measured_partial'])->toBeFalse();
});

it('assigns an hour to the local day of its midpoint whatever the session time zone', function () {
    DB::statement("set time zone 'Europe/Podgorica'");
    $roof = Roof::factory()->showcase()->create();
    ShowcaseFixtures::seedDay($roof, '2026-12-02', 0.0, null);
    ShowcaseFixtures::seedDay($roof, '2026-12-03', 0.0, null);
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-02T23:00:00Z')->update(['kwh_expected' => 1.0]); // 23–24 h, 2. 12.
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-03T00:00:00Z')->update(['kwh_expected' => 2.0]); // 00–01 h, 3. 12.

    $days = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($days['2026-12-02']['expected_kwh'])->toEqualWithDelta(1.0, 0.001)
        ->and($days['2026-12-03']['expected_kwh'])->toEqualWithDelta(2.0, 0.001);
});

it('returns null for a layer missing an hour on a past day or tomorrow', function () {
    $roof = Roof::factory()->showcase()->create();
    ShowcaseFixtures::seedDay($roof, '2026-12-02', 11.39, 12.01, 20);
    ShowcaseFixtures::seedDay($roof, '2026-12-03', 10.84, 11.8);
    ShowcaseFixtures::seedDay($roof, '2026-12-05', 10.72, null);
    DB::table('hourly_series')->where('roof_id', $roof->id)->where('ts', '2026-12-05T22:00:00Z')->delete(); // sat 22–23 h, 5. 12.

    $days = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($days['2026-12-02'])->toMatchArray(['measured_kwh' => null, 'measured_partial' => false])
        ->and($days['2026-12-02']['expected_kwh'])->toEqualWithDelta(11.39, 0.001)
        ->and($days['2026-12-03']['measured_kwh'])->toEqualWithDelta(11.8, 0.001)
        ->and($days['2026-12-03']['measured_partial'])->toBeFalse()
        ->and($days['2026-12-05']['expected_kwh'])->toBeNull();
});

it('returns null, not zero, for days without hours and reads actual production', function () {
    $roof = Roof::factory()->showcase()->create();
    DB::table('actual_production')->insert(['roof_id' => $roof->id, 'day' => '2026-12-02', 'kwh' => 11.1, 'source' => 'manual', 'created_at' => now()]);

    $days = collect($this->getJson('/api/public/showcase')->json('days'))->keyBy('day');

    expect($days['2026-12-01'])->toMatchArray(['expected_kwh' => null, 'measured_kwh' => null, 'measured_partial' => false, 'actual_kwh' => null])
        ->and($days['2026-12-02']['actual_kwh'])->toEqualWithDelta(11.1, 0.001);
});

it('exposes refresh times and a label without personal data', function () {
    $roof = Roof::factory()->showcase()->create([
        'forecast_fetched_at' => '2026-12-04T09:25:12Z', 'satellite_fetched_at' => '2026-12-04T09:45:49Z',
    ]);

    $response = $this->getJson('/api/public/showcase')->assertOk();

    expect($response->json('refreshed'))->toEqual(['forecast' => '2026-12-04T09:25:12Z', 'satellite' => '2026-12-04T09:45:49Z'])
        ->and($response->json('roof.label'))->toBe('Podgorica, kod ugla Dositeja Obradovića i Aerodromske')
        ->and($response->json('roof.system_kw'))->toEqual(['value' => 3.9, 'unit' => 'kW', 'src' => 'voltis'])   // bez procjene
        ->and($response->json('roof'))->toHaveCount(2)->toHaveKeys(['label', 'system_kw'])
        ->and($response->getContent())->not->toContain($roof->user->email)->not->toContain('user_id')->not->toContain('coordinates');
});

it('takes the system size source like Moj krov', function () {   // odluka N7, isto pravilo kao kwp u roof.json (auth-roofs)
    $roof = Roof::factory()->showcase()->create();
    expect($this->getJson('/api/public/showcase')->json('roof.system_kw.src'))->toBe('voltis');   // bez procjene

    Cache::flush();
    $assessment = Assessment::factory()->showcase()->create(['roof_id' => $roof->id]);   // inputs.overrides.kwp null
    expect($this->getJson('/api/public/showcase')->json('roof.system_kw.src'))->toBe('rules');

    Cache::flush();
    $assessment->update(['inputs' => array_replace_recursive($assessment->inputs, ['overrides' => ['kwp' => 3.9]])]);
    expect($this->getJson('/api/public/showcase')->json('roof.system_kw.src'))->toBe('user');
});

it('has a null label when the roof has none', function () {
    Roof::factory()->showcase()->create(['label' => null]);

    expect($this->getJson('/api/public/showcase')->json('roof.label'))->toBeNull();
});

it('answers 404 in Montenegrin without a showcase roof', function () {
    $this->getJson('/api/public/showcase')->assertNotFound()->assertExactJson(['message' => 'Primjer krova trenutno nije dostupan.']);
});
```

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Landing/ShowcaseDaysTest.php` → padaju (501 iz prazne implementacije).
- [ ] **Step 3: Implementiraj `ShowcaseData::build()` (dio: `roof`, `refreshed`, `days`) i `ShowcaseController::__invoke()`**
  - Lokalni dani: `today = $now->setTimezone(tz)->startOfDay()`; dani `today − 6 … today + 1` (uvijek 8).
  - Jedan upit nad `hourly_series` za krov u opsegu `(početak prvog dana, kraj sjutra]` u UTC, grupisan po `((ts - interval '30 minutes') at time zone ?)::date` (tz kao binding), sa `sum/count` za `kwh_expected` i `kwh_measured`. `actual_production` za iste dane. kWh zaokruženo na 2 decimale.
  - Potpunost (isto kao `DailyReport` u planu `monitoring-api`): sloj je potpun kad je `count` jednak broju sati lokalnog dana (23/24/25 preko Carbona u `Europe/Podgorica`). `expected_kwh` = zbir samo za potpun sloj, inače `null`. `measured_kwh`: danas = zbir do sada (`count > 0`), inače `null`; ostali dani = zbir samo za potpun sloj, inače `null`.
  - `measured_partial = dan === danas && measured_kwh !== null`.
  - `label` = `roofs.label` (može biti `null`). `system_kw = Sourced::of((float) $roof->kwp, <src>, 'kW')`, `src` = `user` kad posljednja procjena krova ima `inputs.overrides.kwp !== null`, `rules` uz procjenu, `voltis` bez nje — isto pravilo kao `kwp` u `roof.json` (plan `auth-roofs`; odluka N7). Vremena kao UTC `Y-m-d\TH:i:s\Z` ili `null`.
  - Kontroler: `Cache::remember('landing.showcase', now()->addMinutes(15), fn () => $data->build(CarbonImmutable::now()))`; `null` → 404 sa porukom iz testa (`null` se ne kešira).
- [ ] **Step 4: Pokreni — PASS** (ista komanda).
- [ ] **Step 5: Commit** — `git add app/Http/Controllers/Api/Landing tests/Feature/Landing && git commit -m "feat(landing): showcase daily totals by local day"`

---

### Task 3: API — strane krova, činjenice, godišnja proizvodnja, CO₂, keš i throttle

**Files:**
- Modify: `app/Http/Controllers/Api/Landing/ShowcaseData.php`, `tests/Feature/Landing/ShowcaseFixtures.php`
- Test: `tests/Feature/Landing/ShowcaseFactsTest.php`

**Interfaces:**
- Consumes: `App\Support\Parameters::get(string $key): ParameterValue` (`value`, `unit`, `needsSource`), `Parameters::value(string $key): ?float`, `Sources::collect(array $srcKeys): array`, `App\Models\Assessment` (`roof_id`, `kwh_year`, `economics` — oblik iz plana `pvgis-assess`, `economics.co2_kg_year` = `Sourced`; `fetched_at`), `AssessmentFactory::showcase()`, `Database\Seeders\ParametersSeeder`, `expectMatchesContract(TestResponse $response, string $fixture): void`.
- Produces:
  - kompletan `ShowcaseResponse` (zahtjev 1): `orientation` (4 reda, redom `south, southeast, east, north`, ključevi `orientation_yield_{side}_30`), `yearly` (posljednja procjena showcase krova po `fetched_at`; `kwh_year` iz kolone, `co2_kg_year.value = data_get($assessment->economics, 'co2_kg_year.value')`, `unit 'kg'`, `src 'param:emission_factor_ifi'`), `facts` (6 ključeva iz zahtjeva 1, `unit` iz reda parametra), `sources` (`Sources::collect` nad sortiranim jedinstvenim skupom svih `src` iz odgovora + `pvgis`, `overture`, `open-meteo-forecast`, `open-meteo-satellite`, `user`, `law:oie`, `law:153-dev` — 18 ključeva iz primjera, uz procjenu bez `overrides.kwp`: `rules` dolazi iz `roof.system_kw.src`).
  - `ShowcaseFixtures::assessment(Roof $roof, float $kwhYear, ?float $co2Kg, string $fetchedAt): Assessment` — `Assessment::factory()->showcase()->create(['roof_id' => $roof->id, 'kwh_year' => …, 'fetched_at' => …, 'economics' => <economics stanja showcase sa co2_kg_year = Sourced::of($co2Kg, 'param:emission_factor_ifi', 'kg')>])`; `roof_id` ide u `create` (ne `for()`) da stanje ne napravi drugi showcase krov.

- [ ] **Step 1: Napiši testove koji padaju** (`beforeEach`: `travelTo('2026-12-04T10:00:00Z')`, `$this->seed(ParametersSeeder::class)`, `Roof::factory()->showcase()->create()`)

```php
it('serves the four roof sides from parameters', function () {
    $orientation = $this->getJson('/api/public/showcase')->json('orientation');

    expect(array_column($orientation, 'side'))->toBe(['south', 'southeast', 'east', 'north'])
        ->and(array_map(fn ($row) => $row['yield']['value'], $orientation))->toEqual([1402, 1325, 1123, 767])
        ->and($orientation[2]['yield']['src'])->toBe('param:orientation_yield_east_30');
});

it('serves facts with their sources and flags unconfirmed ones', function () {
    $response = $this->getJson('/api/public/showcase');

    expect($response->json('facts.system_loss'))->toEqual(['value' => 0.14, 'unit' => 'fraction', 'src' => 'param:system_loss'])
        ->and($response->json('facts.panel_wp_per_m2'))->toEqual(['value' => 225, 'unit' => 'Wp/m²', 'src' => 'param:panel_wp_per_m2'])
        ->and($response->json('sources')['param:panel_wp_per_m2']['needs_source'])->toBeFalse()
        ->and($response->json('facts.emission_factor'))->toEqual(['value' => app(Parameters::class)->value('emission_factor_ifi'), 'unit' => 'kg/kWh', 'src' => 'param:emission_factor_ifi'])
        ->and($response->json('facts.neighbor_radius.value'))->toEqual(150)
        ->and($response->json('facts.simplified_max_kw.value'))->toEqual(16)
        ->and($response->json('facts.cedis_decision_days.value'))->toEqual(30);
});

it('flags a fact whose parameter waits for a source', function () {
    // seed P1 ima 225 bez needs_source; test sam postavlja stanje „nepotvrđeno" (odluka P5)
    DB::table('parameters')->where('key', 'panel_wp_per_m2')->update(['value' => null, 'needs_source' => true]);

    $response = $this->getJson('/api/public/showcase');

    expect($response->json('facts.panel_wp_per_m2.value'))->toBeNull()
        ->and($response->json('sources')['param:panel_wp_per_m2']['needs_source'])->toBeTrue();
});

it('lists a source for every src in the response', function () {
    $json = $this->getJson('/api/public/showcase')->json();
    $srcs = collect(Arr::dot($json))->filter(fn ($v, $k) => str_ends_with($k, '.src'))->unique()->values();

    expect($srcs)->not->toBeEmpty()
        ->and(array_keys($json['sources']))->toContain(...$srcs->all(), 'law:oie', 'law:153-dev', 'open-meteo-forecast', 'open-meteo-satellite', 'overture');
});

it('reads yearly production and CO2 from the latest assessment without the CO2 calculator', function () {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    ShowcaseFixtures::assessment($roof, 3000, 2217.0, '2026-11-01T08:00:00Z');
    ShowcaseFixtures::assessment($roof, 4994, 3691.0, '2026-12-04T09:45:49Z');
    $this->mock(Co2Calculator::class)->shouldNotReceive('calculate');

    $yearly = $this->getJson('/api/public/showcase')->json('yearly');

    expect($yearly['kwh_year'])->toEqual(['value' => 4994, 'unit' => 'kWh', 'src' => 'pvgis'])
        ->and($yearly['co2_kg_year'])->toEqual(['value' => 3691, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'])
        ->and($yearly['fetched_at'])->toBe('2026-12-04T09:45:49Z');
});

it('leaves CO2 null when the assessment has none', function () {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    ShowcaseFixtures::assessment($roof, 4994, null, '2026-12-04T09:45:49Z');

    $yearly = $this->getJson('/api/public/showcase')->json('yearly');

    expect($yearly['kwh_year']['value'])->toEqual(4994)
        ->and($yearly['co2_kg_year'])->toEqual(['value' => null, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi']);
});

it('leaves yearly values null without an assessment', function () {
    expect($this->getJson('/api/public/showcase')->json('yearly'))->toEqual([
        'kwh_year' => ['value' => null, 'unit' => 'kWh', 'src' => 'pvgis'],
        'co2_kg_year' => ['value' => null, 'unit' => 'kg', 'src' => 'param:emission_factor_ifi'],
        'fetched_at' => null,
    ]);
});

it('caches the response for fifteen minutes', function () {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    $this->getJson('/api/public/showcase');
    ShowcaseFixtures::seedDay($roof, '2026-12-03', 10.84, 11.8);

    expect($this->getJson('/api/public/showcase')->json('days.5.expected_kwh'))->toBeNull();
    $this->travel(16)->minutes();
    expect($this->getJson('/api/public/showcase')->json('days.5.expected_kwh'))->toEqualWithDelta(10.84, 0.001);
});

it('throttles at sixty requests per minute', function () {
    foreach (range(1, 60) as $i) {
        $this->getJson('/api/public/showcase')->assertOk();
    }
    $this->getJson('/api/public/showcase')->assertTooManyRequests();
});

it('matches the showcase contract', function () {
    $roof = Roof::query()->where('is_showcase', true)->sole();
    foreach (ShowcaseFixtures::REAL_DAILY as [$day, $expected, $measured]) {
        ShowcaseFixtures::seedDay($roof, $day, $expected, $measured, $day === '2026-12-04' ? 11 : null);
    }
    $roof->update(['forecast_fetched_at' => '2026-12-04T09:45:49Z', 'satellite_fetched_at' => '2026-12-04T09:45:49Z']);
    ShowcaseFixtures::assessment($roof, 4994, 3691.0, '2026-12-04T09:45:49Z');

    expectMatchesContract($this->getJson('/api/public/showcase'), 'showcase.json');
});
```

- [ ] **Step 2: Pokreni — FAIL** — `php artisan test --compact tests/Feature/Landing/ShowcaseFactsTest.php`.
- [ ] **Step 3: Implementiraj ostatak `ShowcaseData::build()` i `ShowcaseFixtures::assessment()`** — vrijednosti iz `Parameters::get()` (`MissingParameter` se ne hvata: nedostajući ključ je greška seed-a, dizajn spec §10); cijeli brojevi iz `parameters` (`decimal`) idu kao `float`; CO₂ samo iz `economics.co2_kg_year.value` posljednje procjene (nedostaje ključ ili procjena → `null`), bez poziva `Co2Calculator` ili bilo kog servisa toka `economics`.
- [ ] **Step 4: Pokreni — PASS** — `php artisan test --compact tests/Feature/Landing` → oba fajla prolaze.
- [ ] **Step 5: Commit** — `git commit -am "feat(landing): showcase sides, facts, yearly CO2, cache and throttle"` (uz `git add` novog testa)

---

### Task 4: Kostur priče — stranica, poglavlja, navigacija, chat dugme, režim prikaza

**Files:**
- Modify: `resources/js/pages/landing/index.tsx`
- Create: `resources/js/features/landing/lib/{chapters,render-mode}.ts`
- Create: `resources/js/features/landing/data/use-showcase.ts`
- Create: `resources/js/features/landing/story/{landing-story,scroll-story,static-story,chapter-nav,chat-launcher,story-context}.tsx`
- Create: `resources/js/features/landing/chapters/dawn.tsx` (+ ljušture `sun-and-shadows.tsx`, `roof-side.tsx`, `panels.tsx`, `realtime.tsx`, `green-agenda.tsx`, `montenegro.tsx` sa naslovom i tekstom iz okvira; puni ih Task 6–11)
- Test: `resources/js/features/landing/lib/{chapters,render-mode}.test.ts`, `resources/js/features/landing/story/landing-story.test.tsx`

**Interfaces:**
- Consumes: `apiGet<T>(path: string): Promise<T>`, `ShowcaseResponse`, `SourceInfo`, `useChatStore` (`open`, `setOpen`), `<ChatPanel variant="hero" />`, layout iz Task 1 Step 3, Wayfinder `showcase` (`@/routes/api/public`) i `map` (`@/routes`).
- Produces:
  - `lib/chapters.ts`: `type ChapterId = 1 | 2 | 3 | 4 | 5 | 6 | 7`; `CHAPTERS: readonly { id: ChapterId; start: number; end: number; navLabel: string }[]` — opsezi tačno kao MOTION §2.2 (`0–0,12`, `0,12–0,28`, `0,28–0,44`, `0,44–0,60`, `0,60–0,74`, `0,74–0,88`, `0,88–1`), `navLabel`: `ZORA`, `SUNCE I SJENKE`, `STRANA KROVA`, `PANELI I TOK ENERGIJE`, `REALNO VRIJEME`, `ZELENA AGENDA`, `PRONAĐI SVOJ KROV`; `chapterProgress(p: number, id: ChapterId): number`; `activeChapter(p: number): ChapterId` (granica pripada sljedećem); `chapterMid(id): number`; `chapterScrollTop(id, layout: { storyTop: number; storyHeight: number; viewportHeight: number }): number` = `storyTop + start × (storyHeight − viewportHeight)`; `chapterTextState(p, id): { opacity: number; y: number }` (ulaz prvih 0,03 opsega `y 16 → 0`, izlaz posljednjih 0,02 `y 0 → −12`, linearno; pogl. 1 vidljivo od `p = 0`, pogl. 7 ne izlazi).
  - `lib/render-mode.ts`: `type RenderMode = 'scene' | 'static'`; `detectRenderMode(env: { reducedMotion: boolean; webgl: boolean; cores?: number; memory?: number; saveData?: boolean }): RenderMode`; `probeEnvironment(): Parameters<typeof detectRenderMode>[0]` (pregledač; nije u testovima).
  - `data/use-showcase.ts`: `type ShowcaseState = { status: 'loading' } | { status: 'ready'; data: ShowcaseResponse } | { status: 'error'; retry: () => void }`; `useShowcase(): ShowcaseState` (jedan poziv po učitavanju stranice).
  - `story/story-context.tsx`: `StoryContext` sa `{ mode: RenderMode; progress: MotionValue<number>; showcase: ShowcaseState }`, `useStory()`. U statičnom režimu `progress` je `motionValue(1)`, pa poglavlja prikazuju krajnje stanje.
  - Svaka komponenta poglavlja: `(props: { id: ChapterId }) => JSX.Element`, čita `useStory()`; lokalni napredak `useTransform(progress, p => chapterProgress(p, id))`.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
// lib/chapters.test.ts
expect(CHAPTERS.map(c => [c.start, c.end])).toEqual([[0, 0.12], [0.12, 0.28], [0.28, 0.44], [0.44, 0.6], [0.6, 0.74], [0.74, 0.88], [0.88, 1]]);
expect(chapterProgress(0.36, 3)).toBeCloseTo(0.5);
expect(chapterProgress(0.1, 3)).toBe(0);
expect(activeChapter(0.12)).toBe(2);
expect(activeChapter(1)).toBe(7);
expect(chapterScrollTop(3, { storyTop: 900, storyHeight: 6300, viewportHeight: 900 })).toBeCloseTo(2412);
const out = chapterTextState(0.11, 1); expect(out.opacity).toBeCloseTo(0.5); expect(out.y).toBeCloseTo(-6);
const inn = chapterTextState(0.135, 2); expect(inn.opacity).toBeCloseTo(0.5); expect(inn.y).toBeCloseTo(8);
for (let p = 0; p <= 1; p += 0.001) expect(CHAPTERS.filter(c => chapterTextState(p, c.id).opacity > 0).length).toBeLessThanOrEqual(1);
expect(chapterTextState(0, 1).opacity).toBe(1);

// lib/render-mode.test.ts
const ok = { reducedMotion: false, webgl: true, cores: 8, memory: 8, saveData: false };
expect(detectRenderMode(ok)).toBe('scene');
expect(detectRenderMode({ ...ok, reducedMotion: true })).toBe('static');
expect(detectRenderMode({ ...ok, webgl: false })).toBe('static');
expect(detectRenderMode({ ...ok, cores: 4, memory: 4 })).toBe('static');
expect(detectRenderMode({ ...ok, cores: 4, memory: 8 })).toBe('scene');
expect(detectRenderMode({ ...ok, cores: 4, memory: undefined })).toBe('scene');
expect(detectRenderMode({ ...ok, saveData: true })).toBe('static');
```

`story/landing-story.test.tsx` (`vi.mock` platna scene i Crne Gore → `null`; `apiGet` vraća `fixtures/showcase.json`; `window.scrollTo = vi.fn()`; `beforeEach`: `useChatStore.getState().reset()`; elementu priče postavi `offsetTop 900`, `offsetHeight 6300`, `innerHeight 900`):
- `it('renders one h1 and six h2 in chapter order')` — `h1` „Koliko struje može dati tvoj krov?"; 6 × `h2`, prvi „Svaki krov ima svoje sunce", posljednji „Pronađi svoj krov".
- `it('scrolls to a chapter from the nav')` — dugme `aria-label="Poglavlje 3: Strana krova"` → `scrollTo` sa `{ top: 2412, behavior: 'smooth' }`; uz `vi.spyOn(window, 'matchMedia')` koji za `(prefers-reduced-motion: reduce)` vraća `matches: true` → `behavior: 'auto'`.
- `it('scrolls to an off-screen chapter when keyboard focus enters it')` — fokus na link „Otvori mapu" → `scrollTo` sa `top` od pogl. 7.
- `it('links skip and map buttons to /mapa')` — „Preskoči priču" i „Procijeni krov na mapi" imaju `href="/mapa"`.
- `it('opens the hero chat from the floating button and from chapter buttons')` — klik „Pitaj Voltis" → `useChatStore.getState().open === true`; zatvaranje (`Escape`) → `false`; klik „Pitaj Voltis asistenta" u pogl. 1 → `true`.
- `it('renders all chapters stacked without a canvas in static mode')` — `detectRenderMode` → `'static'`: 7 `section`, nema elementa `[data-story-pinned]`, mock platna nije pozvan.

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/landing`.
- [ ] **Step 3: Implementiraj** po MOTION §2 (arhitektura), §2.2 (prelazi teksta), §2.10 (chat omotač: `opacity 0 → 1`, `scale 0,96 → 1`, ishodište donji desni ugao, 200 ms; zatvaranje 150 ms; Esc zatvara) i §8 (pristupačnost):
  - `pages/landing/index.tsx`: `<Head>` sa naslovom „Voltis — koliko struje može dati tvoj krov" i opisom iz uvoda pogl. 1; zadrži layout mehanizam iz Task 1 Step 3; renderuje `<LandingStory />`.
  - `scroll-story.tsx`: `<section ref style={{ height: '700vh' }}>` (telefon `700svh`), unutra `div.sticky.top-0.h-screen[data-story-pinned]` sa DOM nebom (Task 5), lijenim platnom, slojem poglavlja, navigacijom i chat dugmetom; `useScroll({ target, offset: ['start start', 'end end'] })` → `useSpring(…, { stiffness: 120, damping: 30, mass: 0.4 })`. Neaktivna poglavlja: `pointer-events: none`, ali ostaju fokusabilna; `focusin` u poglavlju van ekrana → `scrollTo(chapterScrollTop)`.
  - Lijeno platno: `React.lazy(() => import('../scene/scene-canvas'))` učitano na `requestIdleCallback` (rezerva `setTimeout 1500`) ili prvi skrol; `Suspense` bez sadržaja (tekst je već tu).
  - `chapter-nav.tsx`: 7 dugmadi desno (`aria-label="Poglavlje N: <Naziv>"`, `aria-current` na aktivnom), donji lijevi brojač `0N / 07 · <navLabel>` (IBM Plex Mono), link „Preskoči priču" gore.
  - `chat-launcher.tsx`: pilula „Pitaj Voltis" (desktop) / krug (telefon, `aria-label="Pitaj Voltis"`); omotač sa `<ChatPanel variant="hero" />` kad je `open`.
  - `dawn.tsx` (pogl. 1) tačno po okviru Landing 1 (1440/390): eyebrow „PODGORICA · ZORA", `h1`, uvod (telefon: kraći tekst iz okvira 390), dugmad „Procijeni krov na mapi →" (Wayfinder `map`) i „Pitaj Voltis asistenta", tri oznake („bez prijave", „1–2 minuta", „svaki broj ima izvor"), „SKROLUJ" pri dnu, oznaka „kamera prati miš" samo na `(hover: hover)`, vidljiva dok je `p < 0,12`.
  - Ljušture pogl. 2–7: eyebrow, `h2` i tekst iz okvira 1440/390 (razlike na telefonu iz okvira 390).
- [ ] **Step 4: Pokreni — PASS**; `npm run types:check` → bez grešaka.
- [ ] **Step 5: Commit** — `git add resources/js/pages/landing resources/js/features/landing && git commit -m "feat(landing): scroll story shell, chapters, nav and chat launcher"`

---

### Task 5: Scena kuće — osnova, kamera, sunce, nebo, materijali, režim za snimke

**Files:**
- Create: `resources/js/features/landing/lib/{camera,sun-path,sky,easing}.ts`
- Create: `resources/js/features/landing/scene/{scene-canvas,house,surroundings,sun-light,materials,halo,still-frame}.tsx`
- Create: `resources/js/features/landing/story/sky-backdrop.tsx`
- Create: `public/landing/textures/*.webp`
- Modify: `docs/design/ASSETS.md` (§1, redovi koje tok koristi), `resources/js/pages/landing/index.tsx` (`?still=`)
- Test: `resources/js/features/landing/lib/{camera,sun-path,sky}.test.ts`

**Interfaces:**
- Consumes: `CHAPTERS`, `chapterProgress`, `activeChapter`, `chapterMid`, `useStory()`.
- Produces:
  - `lib/easing.ts`: `easeOut`, `easeInOut` — `cubicBezier` iz `motion` sa vrijednostima tokena `ease-out`/`ease-in-out` iz `tokens.json`.
  - `lib/camera.ts`: `type Vec3 = [number, number, number]`; `HOUSE_CAMERA_KEYS: { p: number; position: Vec3; target: Vec3 }[]` (početni kadrovi pogl. 1–6 iz MOTION §2.2 + kraj pogl. 6 = početak pogl. 6); `houseCameraAt(p: number): { position: Vec3; target: Vec3 }` (interpolacija `easeInOut` između ključeva na granicama poglavlja); `viewOffset(phone: boolean, w: number, h: number): [number, number, number, number, number, number]` (desktop `w, h, −0,2w, 0,02h, w, h`; telefon `w, h, 0, 0,2h, w, h`); `mouseYawPitch(pointer: { x: number; y: number }, p: number): { yawDeg: number; pitchDeg: number }` (±4°, ±2°, jačina linearno 1 → 0 od `p = 0,06` do `0,12`).
  - `lib/sun-path.ts`: `sunDirection(azimuthDeg: number, elevationDeg: number): Vec3` = `(cos el·sin az, sin el, −cos el·cos az)`; `sunAt(p: number): { azimuthDeg: number; elevationDeg: number; intensity: number; color: string }` po MOTION §2.2/§2.3 (ispod 0° jačina 0,05; boja `#FFB35C` → `#FFF4E0` linearno od 0° do 25°).
  - `lib/sky.ts`: `SKY` = 6 trojki `[top, bottom, glow]` iz prototipa (`landing-scene.html` red `const SKY`); `skyAt(p: number): { top: string; bottom: string; glow: number }` sa pretapanjem u sljedeće poglavlje u posljednjih 20 % opsega; `skyCss(sky): string` (isti `radial-gradient` + `linear-gradient` kao prototip). Bez uvoza iz `three` (koristi ga DOM nebo u prvom prikazu); isto važi za `lib/chapters.ts`, `lib/render-mode.ts`, `lib/roof-side.ts`, `lib/showcase-view.ts`, `lib/green-agenda.ts`.
  - `scene/scene-canvas.tsx` (default export, lijeno): `<Canvas frameloop="demand" dpr={[1, 2]} (telefon [1, 1.5]) gl={{ alpha: true }} shadows>`; `aria-hidden`; `touch-action: pan-y`; ACES, ekspozicija 1,25; magla iz MOTION §2.1; `useFrame` čita `progress.get()`; `invalidate()` na promjenu `progress`; drei `PerformanceMonitor`: ispod 30 fps duže od 2 s → `dpr 1` i bez sjenki, drugi put → `onDegrade()` prebacuje priču u statični režim.
  - `scene/still-frame.tsx`: `<StillFrame chapter: ChapterId; side?: ShowcaseSide />` — `fixed inset-0 z-[100]`, samo nebo + platno na `chapterMid(chapter)`, `preserveDrawingBuffer`; kad drei `useProgress().active === false`, postavi `document.documentElement.dataset.stillReady = 'true'`. Stranica ga učitava lijeno (`React.lazy`, da `three` ne uđe u prvi prikaz) kad URL ima `still=1…7`.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const expectVec = (a: Vec3, e: Vec3) => a.forEach((v, i) => expect(v).toBeCloseTo(e[i]));
expectVec(houseCameraAt(0).position, [22, 9, 25]); expectVec(houseCameraAt(0).target, [0, 2, 0]);
expectVec(houseCameraAt(0.12).position, [20, 11, 24]);
expectVec(houseCameraAt(0.28).position, [14, 15, 19]);
expectVec(houseCameraAt(0.60).target, [0, 2.6, 0]);
expect(viewOffset(false, 1440, 900)).toEqual([1440, 900, -288, 18, 1440, 900]);
expect(mouseYawPitch({ x: 1, y: 1 }, 0)).toEqual({ yawDeg: 4, pitchDeg: 2 });
expect(mouseYawPitch({ x: 1, y: 1 }, 0.09).yawDeg).toBeCloseTo(2);
expect(mouseYawPitch({ x: 1, y: 1 }, 0.12).yawDeg).toBe(0);
const s = sunDirection(180, 45); expect(s[0]).toBeCloseTo(0); expect(s[1]).toBeCloseTo(0.7071); expect(s[2]).toBeCloseTo(0.7071);
expect(sunAt(0.2).azimuthDeg).toBeCloseTo(180); expect(sunAt(0.2).elevationDeg).toBeCloseTo(57); expect(sunAt(0.2).intensity).toBeCloseTo(3.2);
expect(sunAt(0)).toMatchObject({ azimuthDeg: 95, elevationDeg: -6, intensity: 0.05 });
expect(sunAt(0.36)).toMatchObject({ azimuthDeg: 180, elevationDeg: 45, intensity: 3.2, color: '#FFF4E0' });
expect(skyAt(0.36)).toMatchObject({ top: '#0A1220', bottom: '#1B2740' });
expect(skyAt(0.11999999)).toMatchObject({ top: '#1B2740', bottom: '#6C7FA0' }); // pretapanje u pogl. 2 skoro završeno
```

- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/landing/lib`.
- [ ] **Step 3: Implementiraj lib funkcije** i pokreni testove → PASS.
- [ ] **Step 4: Resursi** — izaberi CC0 teksture sa ambientCG/Poly Haven (crijep, malter, drvo, tlo/šljunak; boja + hrapavost + normal), upiši svaki red u `docs/design/ASSETS.md` §1 (naziv, URL, CC0, fajl, gdje) **prije** kopiranja; `cwebp -q 80 -resize 1024 0` (desktop) i `-resize 512 0` (telefon) → `public/landing/textures/<ime>-{1024,512}.webp`. `du -ch public/landing/textures | tail -1` → ≤ 1,5M. Ako budžet ne staje: prvo izbaci normal mape okoline, pa smanji drvo na 512.
- [ ] **Step 5: Implementiraj scenu** — geometrija i mjere iz MOTION §2.1 (kuća 8 × 3 × 6, krov 2 × 8,7 × 0,18 × 4,0 pod 30°, sljeme po X, ploha ka +Z je praćena strana; dimnjak, trem, vrata, staza, 3 prozora sa `emissive #FFB35C` + `halo`; susjedi, drveće, tlo r 22, planine, postolje i strelica iz Task 7 su ovdje samo grupa `house`), izgled iz kadrova (MOTION §2.0: lijeva trećina mirna i tamna, jedan topao izvor naspram hladne plave, mat PBR, meke sjenke `AccumulativeShadows` ili PCSS, okruženje `<Environment><Lightformer …/></Environment>`), svjetla po §2.1, sunce iz `sunAt`/`sunDirection`, kamera iz `houseCameraAt` + `viewOffset` + `mouseYawPitch` (isključeno na `(hover: none)` i uz reduced motion, prigušenje `damp(…, 4, delta)`), nebo `sky-backdrop.tsx` iza providnog platna (`skyCss(skyAt(p))`). Prozori svijetle u pogl. 1, gase se do `t = 0,2` pogl. 2.
- [ ] **Step 6: Snimak i poređenje sa kadrom 1** — sa `npm run build` (ili `npm run dev` u pozadini):

```bash
mkdir -p "$TMPDIR/landing-shots"
"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --use-angle=swiftshader --enable-unsafe-swiftshader \
  --hide-scrollbars --window-size=1440,900 --virtual-time-budget=20000 \
  --screenshot="$TMPDIR/landing-shots/ch1-1440.png" "https://voltis-landing.test/?still=1"
```

Pogledaj `$TMPDIR/landing-shots/ch1-1440.png` i `docs/design/kadrovi/kadar-1-zora-1440.jpg` (Read): kuća u desnoj polovini, lijeva trećina tamna (`ink-950`), narandžasta traka zore iza brda, topao prozor, hladno plavo tlo. Isto za `390,844` naspram `kadar-1-zora-390.jpg` (kuća u gornjih 55 %). Ispravljaj dok se kompozicija, pravac svjetla i paleta ne poklope; preostale razlike zapiši za izvještaj (Task 13).
- [ ] **Step 7: Provjere** — `npm run test`, `npm run types:check` → prolaze; u sceni `renderer.info.render.triangles` ≤ 80.000 i `calls` ≤ 60 (privremeni `console.info` u `still` režimu, ukloni prije commita).
- [ ] **Step 8: Commit** — `git add resources/js/features/landing resources/js/pages/landing public/landing/textures docs/design/ASSETS.md && git commit -m "feat(landing): house scene, camera, sun, sky and still mode"`

---

### Task 6: Poglavlje 2 — sunce i sjenke

**Files:**
- Modify: `resources/js/features/landing/chapters/sun-and-shadows.tsx`
- Create: `resources/js/features/landing/scene/sun-disc.tsx`
- Modify: `resources/js/features/landing/lib/sun-path.ts`
- Test: `resources/js/features/landing/lib/sun-path.test.ts`, `resources/js/features/landing/chapters/sun-and-shadows.test.tsx`

**Interfaces:**
- Consumes: `useStory()`, `ShowcaseResponse.facts.neighbor_radius`, `sources`, `<SourceBadge src sources />`.
- Produces: `timeOfDayLabel(t: number): string` — `06:00 + t × 12 h`, zaokruženo naniže na 5 min, `HH:MM`.

- [ ] **Step 1: Napiši testove koji padaju**
  - `timeOfDayLabel(0) === '06:00'`, `timeOfDayLabel(1) === '18:00'`, `timeOfDayLabel(0.3125) === '09:45'`, `timeOfDayLabel(0.5) === '12:00'`.
  - `it('lists the three inputs with their sources')` — sa `showcase` iz fixture-a: redovi „Brda i planine oko tebe" (`SourceBadge src="pvgis"`), „Susjedne zgrade u krugu od 150 m" (`src="overture"`, broj iz `facts.neighbor_radius`), „Sunce i oblaci po satima" (`src="open-meteo-forecast"`); dok je `status: 'loading'`, drugi red ima skelet umjesto broja i ne sadrži „150".
- [ ] **Step 2: Pokreni — FAIL**.
- [ ] **Step 3: Implementiraj** — DOM po okviru Landing 2 (eyebrow „SAMO ZA TVOJ KROV"); vremenska traka 06:00–18:00 sa oznakom `timeOfDayLabel(t)` (traka `scaleX`, ne `width`); u sceni sunčev disk (emisiona kugla `sun-500` + halo) i luk (linija bijela 25 %) u ravni iza kuće, disk ide po luku dok `t` ide 0 → 1, vidljiv samo u pogl. 2 (MOTION §2.3); sjenke prate `sunAt`.
- [ ] **Step 4: Pokreni — PASS**; snimak `?still=2` (1440 i 390, komanda iz Task 5 Step 6) pored `kadrovi/kadar-2-sunce-i-sjenke-*.jpg` — sunčev disk, tanak luk, slojevi brda u izmaglici, kuća bez panela; ispravi razlike.
- [ ] **Step 5: Commit** — `git commit -am "feat(landing): chapter 2 sun path and shadows"` (uz `git add` novih fajlova)

---

### Task 7: Poglavlje 3 — strana krova

**Files:**
- Create: `resources/js/features/landing/lib/roof-side.ts`
- Modify: `resources/js/features/landing/chapters/roof-side.tsx`, `resources/js/features/landing/scene/{house,surroundings}.tsx`
- Create: `resources/js/features/landing/scene/{pedestal,side-arrow}.tsx`
- Test: `resources/js/features/landing/lib/roof-side.test.ts`, `resources/js/features/landing/chapters/roof-side.test.tsx`

**Interfaces:**
- Consumes: `ShowcaseResponse.orientation`, `sources`, `useStory()`, `easing`.
- Produces (`lib/roof-side.ts`):
  - `SIDES: readonly { id: ShowcaseSide; label: 'Jug' | 'Jugoistok' | 'Istok' | 'Sjever'; sceneLabel: string; rotationDeg: number }[]` — rotacije iz prototipa: `south 0`, `southeast −45`, `east −90`, `north 180`; `sceneLabel` „KROV GLEDA NA JUG / JUGOISTOK / ISTOK / SJEVER".
  - `sidePercentages(orientation: ShowcaseResponse['orientation']): Record<ShowcaseSide, number | null>` — `round(yield / yield_south × 100)`; `null` za stranu bez vrijednosti, sve `null` ako jug nema vrijednost.
  - `nearestSide(rotationDeg: number): ShowcaseSide` — najmanja kružna razlika.
  - `dragRotation(startDeg: number, dx: number): number` — `startDeg + 0,4 × dx`.
  - `isHorizontalDrag(dx: number, dy: number): boolean` — `|dx| > |dy| && |dx| > 6`.
  - `useRoofSide()` (zustand u istom fajlu): `{ side: ShowcaseSide; rotation: MotionValue<number>; interacted: boolean; select(side): void; beginDrag(): void; drag(dx): void; endDrag(): void }` — `select`/`endDrag` animiraju `rotation` oprugom `{ stiffness: 260, damping: 28 }` (reduced motion: odmah); `side` se mijenja čim `nearestSide(rotation)` pređe granicu.
  - `useRoofSideDemo(active: boolean): void` — jednom po učitavanju: 1,5 s poslije ulaska u pogl. 3 bez dodira prolazi jugoistok → istok → sjever → jug, korak 1 s; bilo koji `select`/`beginDrag`/tastatura prekida.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const rows = fixture.orientation; // resources/js/fixtures/showcase.json
expect(sidePercentages(rows)).toEqual({ south: 100, southeast: 95, east: 80, north: 55 });
expect(sidePercentages(rows.map(r => r.side === 'south' ? { ...r, yield: { ...r.yield, value: null } } : r))).toEqual({ south: null, southeast: null, east: null, north: null });
expect(nearestSide(-30)).toBe('southeast'); expect(nearestSide(-70)).toBe('east');
expect(nearestSide(120)).toBe('north'); expect(nearestSide(-140)).toBe('north'); expect(nearestSide(40)).toBe('south');
expect(dragRotation(0, -100)).toBe(-40);
expect(isHorizontalDrag(10, 3)).toBe(true); expect(isHorizontalDrag(5, 1)).toBe(false); expect(isHorizontalDrag(10, 30)).toBe(false);
```

`chapters/roof-side.test.tsx` (`vi.useFakeTimers()`):
- `it('is a radio group that changes side with arrow keys')` — `role="radiogroup"` sa imenom „Strana krova", 4 `radio`; `ArrowRight` sa „Jug" → izabran „Jugoistok"; veliki broj „95 %" u elementu sa `aria-live="polite"`; trake imaju 100/95/80/55 %.
- `it('shows a skeleton while loading and a message without numbers on error')` — `loading` → skelet, nijedan tekst ne odgovara `/\d+ %/`; `error` → „Podaci trenutno nijesu dostupni." i dugme „Pokušaj ponovo" koje zove `retry`; radio grupa i dalje radi.
- `it('runs the demo once after 1.5 s and stops on first touch')` — pogl. 3 aktivno: `advanceTimersByTime(1500)` → „Jugoistok"; `+1000` → „Istok"; zatim klik „Sjever" → `+5000` → i dalje „Sjever"; ponovni ulazak u pogl. 3 ne pokreće demo.
- `it('cites the source table under the bars')` — tekst „Izvor:" + `sources['param:orientation_yield_south_30'].label` + datum.
- [ ] **Step 2: Pokreni — FAIL**.
- [ ] **Step 3: Implementiraj** po MOTION §2.5 i okviru Landing 3 (+ stanje Istok, + 390): kartica (segmenti, veliki broj sa brojačem 400 ms `--ease-out` i `tabular-nums`, „struje u odnosu na jug", badge izvora, napomena „najviše što krov može" samo za jug, 4 trake preko `scaleX`, izabrana `sun-500`, ostale bijele 45 %, red izvora); etiketa u sceni (`sceneLabel`, prelaz 150 ms) i oznaka „prevuci da okreneš kuću" (telefon: eyebrow „OKRENI KUĆU PRSTOM"); u sceni postolje (prsten r 10,4–11,6 + 72 crtice `InstancedMesh`, `opacity = clamp(t/0,15)·clamp((1−t)/0,1)`), praćena ploha krova u `sun-500` i strelica na tlu (djeca grupe `house`), rotacija grupe iz `rotation`; prevlačenje na platnu samo u pogl. 3 i samo kad `isHorizontalDrag`; skrol nikad ne okreće kuću.
- [ ] **Step 4: Pokreni — PASS**; snimci `?still=3` i `?still=3&side=east` (1440, 390) pored `kadar-3-strana-krova-*.jpg` i `export/landing-3-strana-krova-istok-1440.png`; ispravi razlike.
- [ ] **Step 5: Commit** — `git commit -m "feat(landing): chapter 3 roof side with drag, snap and demo"` (uz `git add`)

---

### Task 8: Poglavlje 4 — paneli i tok energije

**Files:**
- Create: `resources/js/features/landing/lib/panel-flight.ts`
- Modify: `resources/js/features/landing/chapters/panels.tsx`
- Create: `resources/js/features/landing/scene/{solar-panels,energy-flow,grid-pole}.tsx`
- Test: `resources/js/features/landing/lib/panel-flight.test.ts`, `resources/js/features/landing/chapters/panels.test.tsx`

**Interfaces:**
- Consumes: `ShowcaseResponse.facts.{system_loss, panel_wp_per_m2}`, `sources['law:oie']`, `easeOut`.
- Produces:
  - `panelFlight(i: number, t: number, home: { position: Vec3; rotation: Vec3 }): { position: Vec3; rotation: Vec3; scale: number }` — start `(x + 0,9·(i mod 5 − 2), 9 + 0,6i, z − 4)`, rotacija `(0,6, 0,4i, 0,3)`; `t_i = clamp((t − 0,04i) / 0,3)`, kriva `easeOut`; `scale = 1 + 0,04·sin(π t_i)` (MOTION §2.6).
  - `energyDrawn(t: number): number` — 0 do `t = 0,5`, 1 od `t = 0,85`, linearno između.
  - `<PanelTooltip facts sources />` (DOM, pozicija = projekcija centra panela).

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const expectVec = (a: Vec3, e: Vec3) => a.forEach((v, i) => expect(v).toBeCloseTo(e[i]));
const home = { position: [1, 2, 3] as Vec3, rotation: [Math.PI / 6, 0, 0] as Vec3 };
const start = panelFlight(0, 0, home); expectVec(start.position, [-0.8, 9, -1]); expectVec(start.rotation, [0.6, 0, 0.3]); expect(start.scale).toBe(1);
const landed = panelFlight(0, 0.3, home); expectVec(landed.position, [1, 2, 3]); expectVec(landed.rotation, [Math.PI / 6, 0, 0]); expect(landed.scale).toBeCloseTo(1);
expectVec(panelFlight(9, 0.3, home).position, [2.8, 14.4, -1]);
expect(energyDrawn(0.5)).toBe(0); expect(energyDrawn(0.675)).toBeCloseTo(0.5); expect(energyDrawn(0.9)).toBe(1);
```

`chapters/panels.test.tsx`: `it('shows panel facts with sources')` — tooltip (otvoren hover-om/dodirom) ima red „Koliko panela staje na krov" sa vrijednošću iz fixture-a (`` `${formatNumber(fixture.facts.panel_wp_per_m2.value!)} Wp/m²` ``, seed P1: 225) i `SourceBadge src="param:panel_wp_per_m2"`, bez oznake „nepotvrđeno"; kad test sam postavi `facts.panel_wp_per_m2.value` na `null` i `sources['param:panel_wp_per_m2'].needs_source` na `true` (P5) → isti red sa „nepotvrđeno" i bez broja; i red „Gubici u kablovima i pretvaraču" sa „14 %" i `SourceBadge src="param:system_loss"`; nema reda „PANEL · HOVER". `it('renders the roof, house and grid nodes')` — tri čvora „Krov · proizvodnja", „Kuća · potrošnja", „Mreža · višak" i tvrdnja „Obračun je jednom godišnje, 1. aprila." sa badge-om zakona.
- [ ] **Step 2: Pokreni — FAIL**.
- [ ] **Step 3: Implementiraj** po MOTION §2.6 i okviru Landing 4: 10 panela (`InstancedMesh` 1,45 × 0,06 × 1,62, 5 × 2, djeca grupe `house`) koji dolijeću; cijev r 0,05 `emissive sun-500` krov → zid → tlo → stub sa `setDrawRange` po `energyDrawn`, poslije toga crtice teku (1,2 s po ciklusu; `invalidate` u rAF samo dok je pogl. 4 aktivno i kartica vidljiva); stub (valjak 7,2 m + 2 prečke na (12, 0, 6,5)) vidljiv od pogl. 4; hover/dodir panela → `emissive 0 → 0,35` za 150 ms i tooltip (`opacity`, `y 4 → 0`, 150 ms; telefon: zatvaranje dodirom van); prozori opet svijetle od `t = 0,9`.
- [ ] **Step 4: Pokreni — PASS**; snimak `?still=4` (1440, 390) pored `kadar-4-paneli-i-tok-energije-*.jpg`; ispravi razlike.
- [ ] **Step 5: Commit** — `git commit -m "feat(landing): chapter 4 panels and energy flow"` (uz `git add`)

---

### Task 9: Poglavlje 5 — očekivano, izmjereno, stvarno

**Files:**
- Create: `resources/js/features/landing/lib/showcase-view.ts`
- Modify: `resources/js/features/landing/chapters/realtime.tsx`
- Create: `resources/js/features/landing/chapters/showcase-chart.tsx`, `resources/js/features/landing/scene/satellite.tsx`
- Test: `resources/js/features/landing/lib/showcase-view.test.ts`, `resources/js/features/landing/chapters/realtime.test.tsx`

**Interfaces:**
- Consumes: `ShowcaseResponse.{roof, refreshed, days, sources}`, `formatNumber`, `formatDayMonth(iso: string): string` (`@/lib/format`, Faza A: „3.12.", `Europe/Podgorica`; tok nema svoj formater datuma — odluka N8).
- Produces (`lib/showcase-view.ts`):
  - `chartModel(days: ShowcaseDay[], size: { width: number; height: number }): { yMax: number; ticks: number[]; xLabels: string[]; expected: string; measured: string; actual: string | null; partial: { x: number; y: number } | null; connector: { from: { x: number; y: number }; to: { x: number; y: number } } | null }` — `yMax = max(5, ceil(max/5)·5)`, `ticks` po 5; putanje kao SVG `d` u kojima svaka tačka ima svoju komandu `M` ili `L`, `null` vrijednost prekida liniju (novi `M`), nikad 0; djelimičan dan (`measured_partial`, samo danas) nije dio pune linije nego `partial` + `connector` od posljednje pune tačke; `actual = null` kad nijedan dan nema `actual_kwh`; `xLabels` = `formatDayMonth(day)` (`d.M.`).
  - `STALE_AFTER_MINUTES = 120` (isti prag kao `monitoring-ui`; vlastita konstanta, bez uvoza iz `features/monitoring`).
  - `refreshView(refreshed: ShowcaseResponse['refreshed'], now: Date): { text: string; stale: boolean }` — stariji od dva ne-`null` sloja; danas → „osvježeno u HH:MM", ranije → „osvježeno {formatDayMonth} u HH:MM" (`d.M.` bez razmaka, `formatDayMonth` Faze A kao `monitoring-ui`; `Europe/Podgorica`); `stale` kad je stariji od `STALE_AFTER_MINUTES` (tačno 120 min nije); oba `null` → `{ text: 'još nema podataka', stale: true }`.
  - `drawWindow(t: number, line: 'expected' | 'measured' | 'actual'): number` — `pathLength` 0 → 1: očekivano `t` 0,10–0,55, izmjereno 0,18–0,63, stvarno 0,26–0,71.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const m = chartModel(fixture.days, { width: 560, height: 180 });
expect(m.yMax).toBe(15); expect(m.ticks).toEqual([0, 5, 10, 15]);
expect(m.xLabels[0]).toBe('28.11.'); expect(m.xLabels[7]).toBe('5.12.');
expect(m.expected.match(/[ML]/g)).toHaveLength(8);
expect(m.measured.match(/[ML]/g)).toHaveLength(6);       // 28.11.–3.12.; 4.12. je djelimičan
expect(m.partial).not.toBeNull(); expect(m.connector).not.toBeNull(); expect(m.actual).toBeNull();
const gap = fixture.days.map(d => d.day === '2026-11-30' ? { ...d, measured_kwh: null } : d);
expect(chartModel(gap, { width: 560, height: 180 }).measured.match(/M/g)).toHaveLength(2);
expect(refreshView({ forecast: '2026-12-04T09:25:12Z', satellite: '2026-12-04T09:45:49Z' }, new Date('2026-12-04T10:00:00Z'))).toEqual({ text: 'osvježeno u 10:25', stale: false });
expect(refreshView({ forecast: '2026-12-04T09:25:12Z', satellite: null }, new Date('2026-12-04T12:00:00Z')).stale).toBe(true);
expect(refreshView({ forecast: '2026-12-03T09:25:00Z', satellite: '2026-12-03T09:25:00Z' }, new Date('2026-12-04T10:00:00Z')).text).toBe('osvježeno 3.12. u 10:25');
expect(refreshView({ forecast: '2026-12-04T07:45:49Z', satellite: '2026-12-04T09:45:49Z' }, new Date('2026-12-04T09:45:49Z')).stale).toBe(false); // tačno 120 min
expect(refreshView({ forecast: '2026-12-04T07:44:49Z', satellite: '2026-12-04T09:45:49Z' }, new Date('2026-12-04T09:45:49Z')).stale).toBe(true);
expect(refreshView({ forecast: null, satellite: null }, new Date())).toEqual({ text: 'još nema podataka', stale: true });
expect(drawWindow(0.1, 'expected')).toBe(0); expect(drawWindow(0.55, 'expected')).toBe(1); expect(drawWindow(0.405, 'measured')).toBeCloseTo(0.5);
```

`chapters/realtime.test.tsx`: `it('titles the card with the roof and system size')` — „Podgorica, kod ugla Dositeja Obradovića i Aerodromske · sistem od 3,9 kW" i „koliko struje dnevno, kWh · posljednjih 7 dana i sjutra"; bez `label` → „Primjer krova · sistem od 3,9 kW". `it('keeps the actual line in the legend only')` — legenda „stvarno (dodaješ ti)", nema `path[data-line="actual"]`. `it('shows a skeleton, then a message with retry on error')` — nijedan broj iz `days` u DOM-u u stanju `error`. `it('marks a stale refresh')` — `refreshed` star 3 h → čip ima `data-stale="true"`. `it('cites each layer')` — „Očekivano" (`open-meteo-forecast`), „Izmjereno" (`open-meteo-satellite`), „Stvarno" (`user`).
- [ ] **Step 2: Pokreni — FAIL**.
- [ ] **Step 3: Implementiraj** po MOTION §2.7 i okviru Landing 5 (+390): SVG `viewBox` iz `chartModel`, `motion.path` sa `pathLength` iz `drawWindow(t, …)`, tačke `scale 0 → 1` kad ih linija dostigne, djelimičan dan šuplja tačka + tačkasta spojnica, boje iz tokena `series-expected/measured/actual`; čip osvježavanja bez animacije (`data-stale` → izgled `warning`); skelet dok se učitava (pulsira; reduced motion statičan); u sceni satelit (kutija + 2 pločice, visina 17, `x = −16 + 6t`) i niski oblaci iz kadra 5.
- [ ] **Step 4: Pokreni — PASS**; snimak `?still=5` pored `kadar-5-realno-vrijeme-*.jpg`; ispravi razlike.
- [ ] **Step 5: Commit** — `git commit -m "feat(landing): chapter 5 real-time chart"` (uz `git add`)

---

### Task 10: Poglavlje 6 — zelena agenda

**Files:**
- Create: `resources/js/features/landing/lib/green-agenda.ts`
- Modify: `resources/js/features/landing/chapters/green-agenda.tsx`, `resources/js/features/landing/scene/{surroundings,house}.tsx`
- Test: `resources/js/features/landing/lib/green-agenda.test.ts`, `resources/js/features/landing/chapters/green-agenda.test.tsx`

**Interfaces:**
- Consumes: `ShowcaseResponse.{yearly, facts.emission_factor, facts.simplified_max_kw, facts.cedis_decision_days, roof.system_kw, sources}` (`sources['law:153-dev']` za karticu CEDIS-a), `formatNumber(value: number, decimals = 0): string`.
- Produces:
  - `co2View(factor: Sourced<number | null>, yearly: ShowcaseResponse['yearly'], sources: Record<string, SourceInfo>): { kind: 'yearly'; kg: number; factor: number } | { kind: 'factor'; factor: number } | { kind: 'unconfirmed' }` — `unconfirmed` kad faktor nema vrijednost ili `needs_source`; `yearly` kad postoji i `co2_kg_year`.
  - `factorText(factor: number): string` — faktor sa onoliko decimala koliko ih vrijednost parametra ima, najviše 3 (`formatNumber`), da se prikaže tačno ono što piše u `parameters`.
  - `type PaperStatus = 'waiting' | 'filling' | 'filled'`; `paperworkState(t: number): { dev001: PaperStatus; dev002: { status: PaperStatus; progress: number }; annex1: { status: PaperStatus; progress: number } }` po tabeli MOTION §2.8.

- [ ] **Step 1: Napiši testove koji padaju**

```ts
const { yearly, facts, sources } = fixture; // brojevi CO₂ i faktora samo iz fixture-a, nikad zakucani u testu
expect(co2View(facts.emission_factor, yearly, sources)).toEqual({ kind: 'yearly', kg: yearly.co2_kg_year.value, factor: facts.emission_factor.value });
expect(co2View(facts.emission_factor, { ...yearly, co2_kg_year: { ...yearly.co2_kg_year, value: null } }, sources)).toEqual({ kind: 'factor', factor: facts.emission_factor.value });
expect(factorText(0.739)).toBe('0,739'); expect(factorText(0.125)).toBe('0,125'); expect(factorText(0.1234)).toBe('0,123'); expect(factorText(1)).toBe('1');
expect(co2View({ ...fixture.facts.emission_factor, value: null }, fixture.yearly, fixture.sources)).toEqual({ kind: 'unconfirmed' });
expect(paperworkState(0.2).dev001).toBe('waiting'); expect(paperworkState(0.25).dev001).toBe('filled');
expect(paperworkState(0.45).dev002.status).toBe('filling'); expect(paperworkState(0.45).dev002.progress).toBeCloseTo(0.5);
expect(paperworkState(0.6)).toMatchObject({ dev002: { status: 'filled', progress: 1 }, annex1: { status: 'filling', progress: 0 } });
expect(paperworkState(0.7).annex1.progress).toBeCloseTo(0.5); expect(paperworkState(0.8).annex1.status).toBe('filled');
```

`chapters/green-agenda.test.tsx`: `it('shows yearly CO2 for the example roof with its source')` — `` `${formatNumber(fixture.yearly.co2_kg_year.value!)} kg` `` + „manje CO₂ godišnje" + „sistem od 3,9 kW" + `SourceBadge src="param:emission_factor_ifi"`; bez oznake „nepotvrđeno". `it('falls back to the factor and to unconfirmed')` — `factor` → `` `${factorText(fixture.facts.emission_factor.value!)} kg CO₂ manje za svaki kWh sa krova` ``, bez godišnjeg broja; `unconfirmed` → „nepotvrđeno", bez broja. `it('reads limits from parameters')` — „Za sisteme do 16 kW" i „CEDIS odlučuje u roku od 30 dana" (badge `param:cedis_decision_days`), zaglavlje kartice „153-DEV v1" sa `SourceBadge src="law:153-dev"`; statusi „čeka" / „popunjava se…" / „popunjeno" prate `paperworkState`.
- [ ] **Step 2: Pokreni — FAIL**.
- [ ] **Step 3: Implementiraj** po MOTION §2.8 i okviru Landing 6 (+390), uz izmjenu CO₂ kartice iz „Odluka": kartice ulaze na `t = 0,10` (`opacity`, `y 16 → 0`, razmak 70 ms), kvačica `scale 0,6 → 1`, trake `scaleX`; brojač CO₂ (600 ms) samo za `kind: 'yearly'`, krajnja vrijednost odmah u vizuelno skrivenom tekstu; u sceni tlo i drveće prelaze u zeleno (`t` 0–0,4, drveće `scale 0,9 → 1`), hemisfera sa zelenim tlom, topao trem.
- [ ] **Step 4: Pokreni — PASS**; snimak `?still=6` pored `kadar-6-zelena-agenda-*.jpg`; ispravi razlike.
- [ ] **Step 5: Commit** — `git commit -m "feat(landing): chapter 6 CO2 and CEDIS paperwork"` (uz `git add`)

---

### Task 11: Poglavlje 7 — Crna Gora iz vazduha

**Files:**
- Create: `resources/js/features/landing/scripts/build-montenegro.ts`
- Create: `public/landing/terrain/montenegro-z9.png`, `public/landing/data/{montenegro-border.geojson,settlements.json}`
- Create: `resources/js/features/landing/lib/terrain.ts`
- Create: `resources/js/features/landing/montenegro/{montenegro-canvas,terrain-mesh,border-line,settlement-lights}.tsx`
- Modify: `resources/js/features/landing/chapters/montenegro.tsx`, `resources/js/features/landing/story/scroll-story.tsx`, `docs/design/ASSETS.md` (§3: fajlovi u `public/landing/`)
- Test: `resources/js/features/landing/scripts/build-montenegro.test.ts`, `resources/js/features/landing/lib/terrain.test.ts`

**Interfaces:**
- Produces:
  - `scripts/build-montenegro.ts` (jedan fajl, `node:zlib`, bez paketa): `decodePng(buf: Uint8Array): { width: number; height: number; channels: 3 | 4; data: Uint8Array }` (8-bit RGB/RGBA, filteri 0–4, bez prepletanja), `encodePng(img: { width: number; height: number; channels: 3; data: Uint8Array }): Uint8Array` (filter 0), `unfilterLine(type: 0 | 1 | 2 | 3 | 4, line: Uint8Array, prev: Uint8Array, bpp: number): Uint8Array`, `stitchTiles(tiles: { x: number; y: number; img: … }[], cols: number, rows: number): …` (plavi kanal na 0 → 1 m preciznost), `slimSettlements(fc: GeoJSON.FeatureCollection): [number, number, number | null, string | null, 'city' | 'town' | 'village'][]` (`[lng, lat, population, ime samo za city, place]`, 5 decimala); `main()` (samo kad je fajl pokrenut) povuče 25 pločica `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/{x}/{y}.png` (x 281–285, y 186–190), upiše PNG 1280 × 1280 i kopira granicu i naselja iz `docs/design/data/`.
  - `lib/terrain.ts`: `terrariumHeight(r: number, g: number, b: number): number` = `r·256 + g + b/256 − 32768`; `heightUnits(m: number): number` = `m / 2870 × 3`; `settlementSize(population: number | null, place: 'city' | 'town' | 'village'): number` = `min(9, 0,9 + √pop / 48)`, bez podatka 0,7 (selo) ili 1,2; `cityLabelOpacity(t: number): number` = `clamp((easeInOut(t) − 0,6) / 0,4)`; `montenegroCamera(t: number, phone: boolean, podgorica: Vec3): { position: Vec3; target: Vec3; fov: number }` (MOTION §2.4: od `(x_P, 9, z_P + 16)` do `(4, 82, 74)`, telefon `(4, 118, 84)`; cilj od Podgorice ka `(2, 0, 6)`; `fov 30`/`44`); `filmColor(heightM: number, insideBorder: boolean, isLake: boolean): string` (boje `look=film` iz MOTION §2.4).
  - `montenegro/montenegro-canvas.tsx` (default export, lijeno): neprovidno platno, `UnrealBloomPass(0.5, 0.7, 0.9)` iz `three/addons` samo na desktopu; nazivi 7 gradova kao drei `<Html>`.

- [ ] **Step 1: Napiši testove koji padaju**
  - `encodePng` → `decodePng` vraća iste piksele (slika 3 × 2 RGB); `unfilterLine(1, [10, 20, 30, 5, 5, 5], …, 3)` → `[10, 20, 30, 15, 25, 35]`; `unfilterLine(4, …)` na ručno izračunatom Paeth primjeru (3 piksela, `bpp 3`) daje očekivane bajtove; `stitchTiles` od 2 × 2 pločice 2 × 2 px postavlja piksel pločice (1, 1) na (2, 2) i plavi kanal je 0.
  - `slimSettlements` nad prvim feature-om `docs/design/data/settlements.geojson` → `[19.26211, 42.44152, 150799, 'Podgorica', 'city']`; dužina rezultata 1.013.
  - `terrariumHeight(128, 0, 0) === 0`; `terrariumHeight(130, 10, 0) === 522`; `heightUnits(2870) === 3`; `settlementSize(150799, 'city')` ≈ 8,99; `settlementSize(1_000_000, 'city') === 9`; `settlementSize(null, 'village') === 0.7`; `settlementSize(null, 'town') === 1.2`; `cityLabelOpacity(0) === 0`, `cityLabelOpacity(1) === 1`; `montenegroCamera(1, false, p).position` = `[4, 82, 74]`, telefon `[4, 118, 84]`.
- [ ] **Step 2: Pokreni — FAIL** — `npm run test -- resources/js/features/landing`.
- [ ] **Step 3: Implementiraj skriptu i `terrain.ts`**, testovi → PASS.
- [ ] **Step 4: Napravi podatke (jednom, sa mreže, van testova)** — `node resources/js/features/landing/scripts/build-montenegro.ts` → postoje `public/landing/terrain/montenegro-z9.png` (`sips -g pixelWidth -g pixelHeight` → 1280 × 1280), `public/landing/data/montenegro-border.geojson`, `public/landing/data/settlements.json`; `du -h public/landing/terrain/montenegro-z9.png` → ≤ 1,2M (ako je veće: skripta piše 640 × 640 usrednjavanjem 2 × 2 i to zapiši za izvještaj). Upiši fajlove u `docs/design/ASSETS.md` §3 (izvor i atribucija već postoje).
- [ ] **Step 5: Implementiraj scenu i DOM** po MOTION §2.4 i `prototypes/montenegro.html?look=film`: mreža 256 × 256 iz visinske slike, normal mapa iz iste slike (računa se pri učitavanju), boje `filmColor`, Skadarsko jezero, ivice i magla `Fog(#060B15, 118, 215)`, granica kao cijev r 0,1 u `#FFAE1F` bez tonskog mapiranja, naselja kao aditivne tačke `settlementSize`, sunce `#FFB868` 4,6 sa `(−84, 30, 44)` i sjenkama (mapa 4096, telefon 2048); `setViewOffset(w, h, −0,17w, −0,02h, w, h)` na desktopu. Učitavanje: `import()` platna i `fetch` podataka kad `p ≥ 0,74`; prelaz: magla scene kuće raste `t` 0–0,3, na `t = 0,3` zamjena platna (`opacity` 250 ms), pa uzlet `montenegroCamera`. DOM po okviru Landing 7 (+390): eyebrow „CRNA GORA · 3D MAPA", naslov na `t = 0,5`, dugmad na `t = 0,65` („Otvori mapu →" → Wayfinder `map`; „Pitaj Voltis asistenta" → chat), atribucija scene „© OpenStreetMap contributors · Teren: Mapzen / AWS Terrain Tiles, EU-DEM (Copernicus)" dolje lijevo.
- [ ] **Step 6: Provjera** — `npm run test`, `npm run types:check` → prolaze; snimak `?still=7` (1440, 390) pored `kadrovi/kadar-7-crna-gora-*.jpg`: zemlja desno, granica tačno na ivici kopna (uporedi obris; MOTION §2.4 „Tačnost geografije"), svjetla naselja i nazivi 7 gradova; ispravi razlike.
- [ ] **Step 7: Commit** — `git add resources/js/features/landing public/landing docs/design/ASSETS.md && git commit -m "feat(landing): chapter 7 Montenegro terrain flyover"`

---

### Task 12: Statični režim, slike poglavlja i budžet

**Files:**
- Create: `resources/js/features/landing/scripts/{render-stills,check-budget}.ts`
- Create: `public/landing/stills/*.webp`
- Modify: `resources/js/features/landing/story/static-story.tsx`, `resources/js/features/landing/chapters/roof-side.tsx`
- Test: `resources/js/features/landing/scripts/check-budget.test.ts`, `resources/js/features/landing/story/static-story.test.tsx`

**Interfaces:**
- Produces:
  - `render-stills.ts` (`main()`): za `ch1…ch7` i `ch3-{southeast,east,north}` u `1440×900` i `390×844` snimi `?still=N[&side=…]` headless Chrome-om (argumenti kao u Task 5 Step 6; jedini ulaz je `--base=<url>`), pa `cwebp` od `-q 75` naniže do `-q 50` dok fajl nije ≤ 120 KB → `public/landing/stills/ch{N}[-{side}]-{1440|390}.webp`; izvršava samo fiksne argumente (`execFileSync`, bez shell-a).
  - `check-budget.ts`: `collectChunks(manifest: Record<string, { file: string; imports?: string[]; dynamicImports?: string[]; isEntry?: boolean }>, entries: string[]): { initial: string[]; lazy: string[] }` (statički uvozi rekurzivno → `initial`; dinamički uvozi iz `resources/js/pages/landing/index.tsx` i njihovi statički uvozi bez onih iz `initial` → `lazy`); `main()` čita `public/build/manifest.json`, zbraja gzip veličine (`node:zlib`), ispisuje ih i izlazi sa 1 kad je `initial` > 170 KB ili `lazy` > 250 KB.
  - `static-story.tsx`: 7 `<section>` jedna ispod druge; svaka `<picture>` sa `srcset` (390/1440, `loading="lazy"` osim prve, fiksne dimenzije zbog CLS 0) + isti DOM sadržaj poglavlja; pogl. 3 mijenja sliku po strani (`ch3-<side>`) i procenat bez brojača.

- [ ] **Step 1: Napiši testove koji padaju**
  - `collectChunks` nad manifestom `{ 'resources/js/app.tsx': { file: 'a.js', isEntry: true, imports: ['_shared.js'], dynamicImports: ['resources/js/pages/landing/index.tsx'] }, 'resources/js/pages/landing/index.tsx': { file: 'l.js', imports: ['_shared.js'], dynamicImports: ['resources/js/features/landing/scene/scene-canvas.tsx'] }, '_shared.js': { file: 's.js' }, 'resources/js/features/landing/scene/scene-canvas.tsx': { file: 'c.js', imports: ['_three.js'] }, '_three.js': { file: 't.js' } }` sa `entries ['resources/js/app.tsx', 'resources/js/pages/landing/index.tsx']` → `initial ['a.js', 's.js', 'l.js']` (bilo kojim redom), `lazy ['c.js', 't.js']`.
  - `static-story.test.tsx`: `it('renders seven sections with images and working text')` — 7 `section`, `h1` + 6 `h2`, 7 `picture` sa `img[width][height]`, prva bez `loading="lazy"`; `it('switches the chapter 3 image and percent instantly')` — klik „Istok" → `img` pogl. 3 ima `src` koji sadrži `ch3-east`, broj „80 %"; `it('keeps every button and link')` — „Procijeni krov na mapi", „Otvori mapu", oba „Pitaj Voltis asistenta", „Pitaj Voltis".
- [ ] **Step 2: Pokreni — FAIL**.
- [ ] **Step 3: Implementiraj** `static-story.tsx` (MOTION §4 i §6) i obje skripte.
- [ ] **Step 4: Napravi slike** — `npm run build && node resources/js/features/landing/scripts/render-stills.ts --base=https://voltis-landing.test` → 20 fajlova u `public/landing/stills/`; `find public/landing/stills -size +120k` → prazno.
- [ ] **Step 5: Budžet** — `npm run build && node resources/js/features/landing/scripts/check-budget.ts` → izlaz 0; zapiši oba broja za izvještaj. Ako `initial` probija: `LazyMotion` + `m` umjesto `motion` u DOM dijelu, pa ponovi.
- [ ] **Step 6: Pokreni — PASS** (`npm run test`, `npm run types:check`).
- [ ] **Step 7: Commit** — `git add resources/js/features/landing public/landing/stills && git commit -m "feat(landing): static mode with scene stills and bundle budget check"`

---

### Task 13: Završna provjera i predaja

**Files:**
- Modify: ugovorni testovi iz Task 1 Step 6 (briše se samo `->skip('tok: landing')`)

- [ ] **Step 1: Ugovorni testovi** — ukloni `->skip('tok: landing')` iz testova nađenih u Task 1 Step 6 (ništa drugo u tim fajlovima); `php artisan test --compact tests/Feature/Contract` → PASS. Ako pada zbog stanja baze koje priprema ugovorni test (zahtjev 1, zadnji pasus) → `hc send t151 "tok landing: ugovorni test showcase pada: <poruka>"` i čekaj.
- [ ] **Step 2: Sve provjere** — `php artisan test --compact` → PASS ili SKIPPED sa `tok: …`; `vendor/bin/pint --dirty --format agent` → bez preostalih izmjena; `vendor/bin/phpstan analyse` → `[OK] No errors`; `npm run types:check`, `npm run test`, `npm run build` → prolaze; `node resources/js/features/landing/scripts/check-budget.ts` → izlaz 0.
- [ ] **Step 3: Stranica uživo** — https://voltis-landing.test sa `VITE_USE_FIXTURES=true` (`npm run build`): skrol kroz svih 7 poglavlja na 1440 × 900 i 390 × 844 (Chrome DevTools uređaj) — tekst se nikad ne preklapa, pogl. 3 se okreće prevlačenjem i strelicama, vertikalni skrol na telefonu radi preko platna, „Otvori mapu" vodi na `/mapa`, chat dugme otvara panel; uz „Emulate CSS prefers-reduced-motion: reduce" stranica je statična. Zatim bez `VITE_USE_FIXTURES`: `curl -sk https://voltis-landing.test/api/public/showcase | head -c 400` → JSON sa `days` (8) iz baze toka.
- [ ] **Step 4: Vlasništvo** — `git diff --name-only faza-a...HEAD` → samo putanje pod `resources/js/pages/landing/`, `resources/js/features/landing/`, `public/landing/`, `app/Http/Controllers/Api/Landing/`, `routes/api/showcase.php`, `docs/design/ASSETS.md`, `tests/Feature/Landing/`, plus ugovorni testovi sa skinutim `skip`-om.
- [ ] **Step 5: Commit** — `git commit -am "test(landing): enable showcase contract tests"`
- [ ] **Step 6: Javi orkestratoru** — `hc send t151 "tok landing: gotovo, stream/landing, / sa 7 poglavlja + /api/public/showcase (7 dana + sjutra, keš 15 min); budžet initial <N> KB / 3D <M> KB gzip; teren <1280|640> px; razlike od kadrova: <kratko>"`
