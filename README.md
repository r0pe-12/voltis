# Voltis

Procjena solarne elektrane na krovu za objekte u Crnoj Gori: izbor krova na mapi
ili kroz chat, procjena proizvodnje (PVGIS + pv-engine), praćenje po satima i
paket papira za CEDIS.

Ovaj dokument je za osobu koja radi deploy. Sve komande ispod postoje u kodu ili
u `scripts/`; pokreću se iz korijena projekta.

> **Upozorenje:** `php artisan migrate:fresh` (i `migrate:refresh`, `db:wipe`)
> briše tabele sa uvezenim Overture zgradama i eMapa adresama/ulicama. Poslije
> toga se mora ponoviti cijeli uvoz podataka (odjeljak 4). U produkciji
> (`APP_ENV=production`) aplikacija ove komande blokira
> (`DB::prohibitDestructiveCommands`).

## 1. Zahtjevi

| Komponenta | Verzija | Napomena |
|---|---|---|
| PHP | 8.4 | ekstenzije `pdo_pgsql`, `redis` (phpredis, `REDIS_CLIENT=phpredis`) |
| Composer | 2 | |
| PostgreSQL | 18 | sa **PostGIS 3.7** i **pg_trgm**; migracija `enable_postgis` radi `CREATE EXTENSION IF NOT EXISTS postgis` i `pg_trgm`, pa korisnik baze mora imati pravo da ih napravi (ili ih napravi superuser unaprijed) |
| Redis | | sesije, keš i red poslova (`SESSION_DRIVER`, `CACHE_STORE`, `QUEUE_CONNECTION` = `redis`) |
| Node.js | 24 (razvijano na 24.21) | build frontenda (`vp`, Vite+) |
| Python | ≥ 3.12 | za `pv-engine`, preko **uv** |
| duckdb | | samo za uvoz zgrada (`scripts/load_buildings.sh`), treba i internet za ekstenziju `spatial` |
| tippecanoe | | samo za `scripts/build_pmtiles.sh` |

## 2. Env varijable

Polazna tačka je `.env.example`. Ispod su varijable koje aplikacija čita
(`config/*.php`).

### Voltis (`config/voltis.php`)

| Varijabla | Podrazumijevano | Značenje |
|---|---|---|
| `PV_ENGINE_URL` | `http://127.0.0.1:8001` | adresa pv-engine servisa |
| `NOMINATIM_USER_AGENT` | `Voltis/0.1 (studentski projekat)` | Nominatim traži identifikujući User-Agent |
| `EMAPA_BASE_URL` | `https://emapa.me` | katastar (eMapa) |
| `OVERTURE_RELEASE` | prazno | izdanje Overture-a za uvoz zgrada, npr. `2026-11-18.0` (lokalno korišćeno) |
| `IMPORT_BBOX` | `18.43,41.85,20.36,43.56` | jedan ili više okvira `xmin,ymin,xmax,ymax` odvojenih sa `;` (podrazumijevano cijela Crna Gora) |
| `LLM_ENABLED` | `false` | rezervisano; trenutno se nigdje ne koristi |
| `VOLTIS_DEMO_EMAIL` | `demo@voltis.test` | demo korisnik iz `DemoRoofsSeeder`-a i podrazumijevani korisnik za `voltis:validate` |

### Laravel (standardne)

- **Aplikacija:** `APP_NAME` (= `Voltis`, ide u zaglavlje emaila), `APP_ENV`,
  `APP_KEY`, `APP_PREVIOUS_KEYS`, `APP_DEBUG` (u produkciji `false`), `APP_URL`
  (mora biti javna adresa: od nje se prave magic linkovi), `APP_LOCALE` (`cnr`),
  `APP_FALLBACK_LOCALE`, `APP_FAKER_LOCALE`, `APP_MAINTENANCE_DRIVER`,
  `APP_MAINTENANCE_STORE`, `BCRYPT_ROUNDS`.
- **Baza:** `DB_CONNECTION` (= `pgsql`), `DB_HOST`, `DB_PORT`, `DB_DATABASE`,
  `DB_USERNAME`, `DB_PASSWORD`, `DB_URL`, `DB_CHARSET`, `DB_SSLMODE`.
- **Redis:** `REDIS_CLIENT`, `REDIS_HOST`, `REDIS_PORT`, `REDIS_PASSWORD`,
  `REDIS_USERNAME`, `REDIS_URL`, `REDIS_DB`, `REDIS_CACHE_DB`, `REDIS_PREFIX`,
  `REDIS_QUEUE` (podrazumijevano `default`), `REDIS_QUEUE_CONNECTION`,
  `REDIS_QUEUE_RETRY_AFTER` (podrazumijevano 480, mora ostati iznad timeout-a
  posla `FetchHourlySeries` od 420 s). Ako više okruženja dijeli isti Redis,
  svakom dati svoj `REDIS_PREFIX`, inače se poslovi iz redova miješaju.
- **Sesija, keš, red:** `SESSION_DRIVER`, `SESSION_LIFETIME`, `SESSION_ENCRYPT`,
  `SESSION_PATH`, `SESSION_DOMAIN`, `SESSION_SECURE_COOKIE` (u produkciji
  `true`), `SESSION_SAME_SITE`, `CACHE_STORE`, `CACHE_PREFIX`,
  `QUEUE_CONNECTION`, `QUEUE_FAILED_DRIVER`.
- **Mail (magic link za prijavu):** `MAIL_MAILER` (lokalno `log`; u produkciji
  `smtp` ili drugi), `MAIL_SCHEME`, `MAIL_HOST`, `MAIL_PORT`, `MAIL_USERNAME`,
  `MAIL_PASSWORD`, `MAIL_URL`, `MAIL_EHLO_DOMAIN`, `MAIL_FROM_ADDRESS`,
  `MAIL_FROM_NAME`. Za Postmark/Resend/SES: `POSTMARK_API_KEY`,
  `RESEND_API_KEY`, `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`,
  `AWS_DEFAULT_REGION`.
- **Logovi:** `LOG_CHANNEL`, `LOG_STACK`, `LOG_LEVEL`, `LOG_DAILY_DAYS`,
  `LOG_DEPRECATIONS_CHANNEL`.
- **Fajlovi:** `FILESYSTEM_DISK` (`local`); `AWS_*` samo ako se koristi S3.
- **Frontend:** `VITE_APP_NAME` (čita se pri `npm run build`).

Ostale varijable u `config/` (memcached, dynamodb, beanstalkd, SQS, Slack,
Papertrail…) pripadaju Laravel drajverima koje Voltis ne koristi.

Testovi čitaju `.env.testing` (nije u gitu); uputstvo je na vrhu `.env.example`.

## 3. Instalacija

```sh
composer install --no-dev --optimize-autoloader   # lokalno: composer install
cp .env.example .env                              # pa popuniti varijable
php artisan key:generate
createdb voltis                                   # ili kroz hosting panel
php artisan migrate --seed --force
npm ci
npm run build
```

`--seed` puni parametre/tarife (`ParametersSeeder`), granicu Crne Gore
(`MontenegroBorderSeeder`, potrebna za uvoz zgrada) i demo korisnika sa osam
krovova (`DemoRoofsSeeder`).

Inertia SSR je uključen (`config/inertia.php`, `http://127.0.0.1:13714`). Bez
SSR servera stranice se renderuju u pregledaču. Za SSR: `npm run build:ssr` i
proces `php artisan inertia:start-ssr`.

Web server servira `public/`. Lokalno se aplikacija pokreće sa `composer run dev`
(uz scheduler i pv-engine, `AppServiceProvider::boot`).

## 4. Uvoz podataka

Redosljed je bitan: prvo migracije i seed (granica), pa zgrade, pa eMapa, pa
tile-ovi.

### 4.1 Overture zgrade

```sh
# u .env: OVERTURE_RELEASE=2026-11-18.0, IMPORT_BBOX po potrebi
scripts/load_buildings.sh            # ili: scripts/load_buildings.sh 2026-11-18.0
```

Skripta preko duckdb-a snimi zgrade iz okvira u
`storage/app/overture/buildings-<izdanje>-<ključ>.parquet` (postojeći snimak se
ne preuzima ponovo), napravi `.ndjson`, pozove `php artisan voltis:load-buildings`
i upiše izvještaj u `docs/reports/overture-buildings-<izdanje>.md`. Ako se preda
gotov `.parquet` (odjeljak 7) i ostane isti `IMPORT_BBOX`, preuzimanje se
preskače.

### 4.2 eMapa adrese i ulice

```sh
# fajlovi voltis-emapa-*-addresses.ndjson i *-streets.ndjson u storage/app/emapa/
php artisan voltis:import-emapa      # ili --dir=/druga/putanja
```

Fajlovi su preuzeti jednokratno, uz pisanu dozvolu vlasnika
(`docs/permissions/emapa-2026-12-04.md`); ne preuzimati ponovo bez nove
dozvole (`scripts/emapa_browser/README.md`).

### 4.3 Tile-ovi zgrada za mapu

```sh
scripts/build_pmtiles.sh
```

Pravi `public/tiles/buildings.pmtiles` (sloj `buildings`, zoom 14–16) iz baze.
Pokrenuti poslije 4.1 i ponovo kad PVGIS procjene rade, jer se tada u tile-ove
upisuje potencijal krova. Fajl je van gita.

### 4.4 Provjera pv-engine-a (opciono)

```sh
php artisan voltis:validate          # pv-engine naspram PVGIS-a za krovove demo korisnika
```

## 5. pv-engine (Python servis)

```sh
cd pv-engine
uv sync --no-dev
uv run uvicorn pv_engine.main:app --host 127.0.0.1 --port 8001
```

Laravel ga zove na `PV_ENGINE_URL` (`/simulate`, `/validate`); `GET /health`
vraća `{"status":"ok"}`. Servis ne treba biti javno dostupan. Na serveru ga
držati pod supervisorom/systemd-om.

## 6. Red poslova i scheduler

Svi poslovi idu na Redis red `default` (nijedan ne zadaje drugi red):

- `MagicLinkMail` (mail za prijavu, `ShouldQueue`): **bez workera mail sa
  linkom za prijavu nikad ne ode**;
- `FetchHourlySeries` (svaki sat u :25; pokreće se i odmah poslije čuvanja krova),
  `RecalibrateRoofs` (svaki dan u 03:00), `RefreshAssessments` (ponedjeljkom u
  04:00), vrijeme `Europe/Podgorica`.

Worker (pod supervisorom/systemd-om):

```sh
php artisan queue:work redis --queue=default
```

Scheduler (cron, svake minute):

```cron
* * * * * cd /putanja/do/voltis && php artisan schedule:run >> /dev/null 2>&1
```

ili kao stalni proces `php artisan schedule:work`. Poslije svakog deploy-a:
`php artisan queue:restart`.

### 6.1 Konfiguracija servera (produkcija, dualcore)

`deploy/` sadrži kopije onoga što stvarno radi na serveru (bez tajni):
nginx vhost `deploy/nginx/voltis.simonovicp.com.conf` (HTTP/2, gzip, keš
`/build/assets` godinu dana `immutable`, `.mjs` kao JavaScript, `/landing/` dan,
`/tiles/` sat i bez gzip-a za `.pmtiles`) i systemd servisi
`deploy/systemd/voltis-{queue,scheduler,pv-engine}.service`. Svaka izmjena na
serveru ide i u ove fajlove. Instalacija (kao root):

```sh
cp deploy/nginx/voltis.simonovicp.com.conf /etc/nginx/sites-available/voltis.simonovicp.com
ln -sf /etc/nginx/sites-available/voltis.simonovicp.com /etc/nginx/sites-enabled/
nginx -t && systemctl reload nginx

cp deploy/systemd/voltis-*.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now voltis-queue voltis-scheduler voltis-pv-engine
```

Sertifikat (`/etc/letsencrypt/live/voltis.simonovicp.com/`) pravi certbot
(webroot `/var/www/voltis-acme`); PHP-FPM pool `voltis` sluša na
`/run/php/php8.4-fpm-voltis.sock`.

## 7. Fajlovi van gita koje treba predati

| Fajl | Lokalna putanja | Veličina | Obavezno |
|---|---|---|---|
| eMapa adrese i ulice (16 fajlova, 8 opština) | `storage/app/emapa/voltis-emapa-*.ndjson` | 12,6 MB ukupno (12.609.662 B) | da; ne mogu se ponovo preuzeti bez nove dozvole |
| Tile-ovi zgrada | `public/tiles/buildings.pmtiles` | 62 MB (65.263.660 B) | da, ili ponovo `scripts/build_pmtiles.sh` poslije uvoza |
| Overture snimak | `storage/app/overture/buildings-2026-11-18.0-4048928410.parquet` | 77 MB (80.377.245 B) | ne; štedi preuzimanje (važi za podrazumijevani `IMPORT_BBOX`) |

Na serveru ih staviti na iste putanje. Ostalo u `storage/app/overture/`
(`.ndjson`, `buildings-tiles.geojsonseq`) skripte same prave ponovo.

## 8. Testovi

```sh
php artisan test --compact
npm run types:check
npm run test
cd pv-engine && uv run pytest
```

## 9. Poznati nedostaci

Stanje na dan predaje (11.12.2026). Ništa od ovoga ne blokira osnovni tok.

**Podaci i izvori**

- eMapa serveru vraća 403 (`emapa_unavailable`), pa adrese bez uvezenog eMapa
  zapisa idu preko Overture/Nominatim-a; za opštinu u paketu se tada ne dopunjava
  iz eMape.
- Adrese sa slovom u kućnom broju (`40/A`, `69 A`, oko 1,5 % adresa) se ne
  prepoznaju u pretrazi.
- Neispravan UTF-8 u upitu za geokodiranje daje 503 umjesto poruke.
- U `buildings.pmtiles` jedna ćelija (42.8375, 19.2875) nema optimum, pa
  11 od 393.662 zgrada nema potencijal.

**Procjena**

- Nema gornje granice za kWp, cijenu, snagu panela i priključnu snagu u zahtjevu
  za procjenu; nedostajući parametar daje 500 umjesto 503.
- Osvježavanje zastarjelih procjena hvata samo dio grešaka, a kopije krovova
  drugih korisnika se ne osvježavaju.
- Izvori u rezultatu ne navode gubitke sistema i tarife; natpis za CO₂ koristi
  tekst statusa pravila.

**Prijava i sačuvani krovovi**

- Greška baze pri čuvanju krova poslije prijave daje 500 umjesto upozorenja.
- Ako je originalni krov obrisan, čuvanje može napraviti drugi krov i drugi posao.
- Magic link se može tražiti za tuđi email sa proizvoljnom procjenom (mali uticaj).

**Interfejs**

- Promjena vrste potrošnje zadržava upisani broj (50 € postaje 50 kWh).
- Pad `/api/parameters` se prikazuje kao „tarife čekaju potvrdu"; ponovni
  pokušaj zastarjelog rezultata ne pokazuje da je opet pao.
- Mapa: kasni odgovor klika može pregaziti izbor iz chata; pomjeranje mape
  prekida let do rezultata pretrage; crtanje prihvata ponovljena tjemena i oblik
  od ~0 m².
- Chat: ponovni klik na istu zgradu se ignoriše; na telefonu se panel ponovo
  otvara poslije izbora na mapi.
- Praćenje: osa dnevnog grafika ne prati odgovor; 401 pri unosu proizvodnje daje
  opštu poruku umjesto preusmjerenja na prijavu; „1.234" se čita kao 1,234;
  tuđi krov nema 404/403 stranu; baner o zastarjelim podacima uvijek krivi
  Open-Meteo.
- Paket za CEDIS: greška koja nije 401 prebacuje u režim gosta; istovremene
  izmjene napretka mogu pregaziti jedna drugu (nema zaključavanja reda); PDF
  „koraci i rokovi" je snimak stanja na 11.12.2026.
- Početna strana: početni JS je oko 245 KB gzip (cilj 170 KB); nekoliko
  vizuelnih odstupanja od dizajna na telefonu; keš primjera ne zavisi od
  lokalnog datuma.

**API praćenja**

- `?to[]=x` u dnevnom zahtjevu i id krova veći od `PHP_INT_MAX` daju 500.
- Vremenski opsezi pretpostavljaju da baza radi u UTC-u.
