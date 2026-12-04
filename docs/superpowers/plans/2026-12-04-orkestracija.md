# Orkestracija — plan izvršenja „iz komada"

> **For agentic workers:** ovaj plan izvršava orkestrator (glavna sesija). Tokovi izvršavaju svoje planove; ovaj plan određuje kad koji kreće, kako se provjerava i spaja.

**Goal:** Kad Petar kaže „kreni", provesti Fazu A, talase 1–3 i Fazu C do aplikacije spremne za deploy, uz što više paralelnog rada i bez spajanja neprovjerenog koda.

**Architecture:** Orkestrator je glavna Claude Code sesija (hc terminal `t151`). Fazu A radi sam. Svaki tok Faze B je jedan hc child agent u svom git worktree-ju, na svojoj grani i bazi. Agent javlja `hc send t151`; orkestrator provjerava, traži review i spaja u `main` po redu zavisnosti.

**Tech Stack:** `hc` (herdr-core), git worktree, Herd (`herd link`), Homebrew Postgres + PostGIS, `claude-z` (`CLAUDE_CONFIG_DIR=$HOME/.claude-z claude`).

**Spec:** `docs/superpowers/specs/2026-12-04-voltis-design.md`; planovi u `docs/superpowers/plans/` (indeks: `README.md`).

## Global Constraints

- Petar je jedini koji odobrava: dijalog povjerenja u folder, dozvole alata u child sesijama, deploy. Orkestrator ih ne potvrđuje umjesto njega.
- Najviše **6 agenata istovremeno**.
- U `main` ulazi samo grana čije sve provjere prolaze u worktree-ju i ponovo na `main`-u poslije spajanja.
- Nijedan tok ne mijenja ugovore Faze A; zahtjev za izmjenom ide orkestratoru, koji izmjenu pravi na `main`-u i javlja svim aktivnim tokovima da spoje `main`.
- Modeli: backend tokovi i `pv-engine` — `claude-opus-5-5`; vizuelni frontend tokovi (`landing`, `map`, `assess-ui`, `monitoring-ui`, `chat`, `cedis-pack`) — `claude-fable-5-2`.

## Review Focus

1. **Dva toka mijenjaju isti fajl** (kršenje vlasništva) → prije spajanja `git diff --name-only main...stream/<ime>` mora biti podskup kolone „Vlasnik nad" iz `README.md`; inače se vraća toku.
2. **Testovi prolaze u worktree-ju, ali ne na `main`-u** (zavisnost od nespojenog toka) → poslije svakog spajanja puna provjera na `main`-u; pad = revert spajanja i povratak toku.
3. **Agent zapne na dozvoli ili pitanju i čeka** → status `blocked` iz `hc wait`; orkestrator čita ekran i prosljeđuje Petru, ne odgovara umjesto njega.
4. **Agent tvrdi „gotovo" bez dokaza** → orkestrator sam pokreće provjere iz plana toka; izvještaj agenta nije dokaz.
5. **Mreža ili API padne usred rada** (viđeno 4.12.) → `hc send <tok> "nastavi"` poslije oporavka; ako sesija umre, nova sesija na istoj grani sa istim planom i porukom „nastavi od prvog neštikliranog koraka".

---

### Task 1: Faza A

- [ ] Izvrši `2026-12-04-faza-a-temelj.md` u glavnom repou (inline, zadatak po zadatak).
- [ ] Provjera: Task 12 plana Faze A prolazi; postoji tag `faza-a`.
- [ ] Javi Petru da je Faza A gotova.

### Task 2: Priprema worktree-ja za tok `<ime>` (ponavlja se za svaki tok)

- [ ] `git worktree add .worktrees/<ime> -b stream/<ime> faza-a`
- [ ] `cp .env .worktrees/<ime>/.env` i u njemu `DB_DATABASE=voltis_<ime>`, `APP_URL=https://voltis-<ime>.test`; `cp .env.testing .worktrees/<ime>/.env.testing` i u njemu `DB_DATABASE=voltis_<ime>_testing`.
- [ ] `createdb voltis_<ime>`, `createdb voltis_<ime>_testing`; u obje `CREATE EXTENSION postgis; CREATE EXTENSION pg_trgm;`.
- [ ] U worktree-ju: `composer install`, `npm ci`, `php artisan migrate:fresh --seed`; za tokove sa stranicama `herd link voltis-<ime> && herd secure voltis-<ime>`.
- [ ] Provjera: `php artisan test --compact` u worktree-ju prolazi (stanje Faze A).

### Task 3: Pokretanje toka

- [ ] `hc run --bg --name <ime> --cwd .worktrees/<ime> "CLAUDE_CONFIG_DIR=$HOME/.claude-z claude --model <model> \"Izvrši plan docs/superpowers/plans/2026-12-04-tok-<ime>.md zadatak po zadatak (superpowers:executing-plans). Mijenjaš samo fajlove iz kolone Vlasnik nad za tok <ime> u docs/superpowers/plans/README.md. Ne pokrećeš druge agente. Javljaš hc send t151 kad završiš ili zapneš.\""`
- [ ] `hc read <ime>` poslije ~30 s: ako čeka dijalog povjerenja ili dozvolu, javi Petru (`hc attach <ime>`).

### Task 4: Raspored talasa

| Kad | Pokreni (do 6 istovremeno) | Uslov |
|---|---|---|
| poslije Faze A | `pv-engine`, `series`, `rules`, `economics`, `roof-geometry`, `emapa` | – |
| čim se oslobodi mjesto | `buildings-import`, `auth-roofs`, `landing`, `map` | – |
| talas 2 | `pvgis-assess` | spojeni `roof-geometry`, `rules`, `economics`; poslije spajanja ponovo `scripts/build_pmtiles.sh` (potencijal u pločicama) |
| talas 2 | `geocode-sources` | spojen `emapa` |
| talas 2 | `assess-ui`, `monitoring-ui` | – (rade nad primjerima) |
| talas 2 | `monitoring-api` | spojen `series` |
| talas 3 | `chat` | spojeni `map`, `assess-ui` |
| talas 3 | `cedis-pack` | spojen `pvgis-assess` |

Prioritet unutar talasa 1: `pv-engine` → `series` (posao svakog sata; čim su oba spojena, javi Petru da može deploy-ovati ranu verziju sa demo krovovima).

### Task 5: Prijem toka (svaki put kad tok javi „gotovo")

- [ ] U worktree-ju pokreni provjere iz posljednjeg zadatka plana toka; sve mora proći.
- [ ] Provjera vlasništva: `git diff --name-only main...stream/<ime>` ⊆ „Vlasnik nad“ toka ∪ dozvoljeni izuzeci (`tests/Feature/Contract/*` samo skidanje `skip('tok: <ime>')`; `tests/Feature/Foundation/ContainerTest.php` samo brisanje redova `// tok: <ime>`). Izuzetke provjeri čitanjem diff-a tih fajlova.
- [ ] Review: `superpowers:requesting-code-review` nad `main...stream/<ime>`; ozbiljne nalaze vrati toku (`hc send <ime> "<nalazi>"`) i čekaj ponovo.
- [ ] Spajanje: `git merge --no-ff stream/<ime>` u `main`; na `main`-u `php artisan migrate:fresh --seed`, `php artisan test --compact`, `npm run types:check`, `npm run test`, `npm run build`, `cd pv-engine && uv run pytest`.
- [ ] Ako `main` pada: `git revert -m 1 <merge>`, nalaz toku.
- [ ] Ugasi agenta (`hc kill <ime>; hc rm <ime>`), ukloni worktree (`git worktree remove .worktrees/<ime>`), obriši baze toka.
- [ ] Posebni koraci poslije spajanja: `emapa` → na `main`-u `php artisan voltis:import-emapa` (adrese i ulice iz `storage/app/emapa/`); `buildings-import` → `scripts/build_pmtiles.sh`; `pvgis-assess` → ponovo `scripts/build_pmtiles.sh` (potencijal).
- [ ] Javi aktivnim tokovima koji zavise od ovog: `hc send <tok> "main ima <ime>; spoji main (git merge main) prije integracijskog zadatka"`.
- [ ] Kratak izvještaj Petru: šta je spojeno, šta radi, šta slijedi.

### Task 6: Faza C (poslije svih tokova)

- [ ] End-to-end provjera na https://voltis.test: landing → mapa → klik na krov 2090/144 → procjena → prijava → Moj krov → unos proizvodnje → CEDIS paket; chat od landinga do mape.
- [ ] Kontrolna grupa (SPEC §16): orkestrator predlaže 20 zgrada u Podgorici (10 kosih, 10 ravnih; istina iz OSM `roof:direction` ili mjerenje na ortofotu), Petar potvrđuje CSV `storage/app/control-group.csv` (`building_id, true_aspect, true_tilt`). Komanda `app/Console/Commands/ControlGroupCommand.php` (`voltis:control-group {csv}`) preko `RoofGeometry` i `PvgisClient` računa grešku azimuta (°) i razliku proizvodnje (%) po krovu i prosjek; test `tests/Feature/ControlGroup/ControlGroupCommandTest.php` sa `Http::fake` i 2 reda.
- [ ] `/validate` (SPEC §16): `php artisan voltis:validate` za 2 tačke u Podgorici nad pokrenutim pv-engine-om; rezultat (razlika %) u izvještaj. Prag prihvatanja: do 6 % (odluka tima).
- [ ] CSP: middleware `app/Http/Middleware/ContentSecurityPolicy.php` registrovan u `bootstrap/app.php` za `web` grupu; dozvoljeni izvori: `self`, `tiles.openfreemap.org`, `tile.openstreetmap.org`, `s3.amazonaws.com` (terrain), fontovi sa našeg domena; test `tests/Feature/Security/CspTest.php` provjerava zaglavlje na `/` i `/mapa`.
- [ ] Sigurnosni pregled (`/security-review`), throttle, IDOR testovi.
- [ ] `README.md` repoa (pokretanje, arhitektura, izvori, atribucije uključujući eMapa).
- [ ] Za deploy Petru predati i fajlove van gita: `storage/app/emapa/*.ndjson` (pa `voltis:import-emapa` na serveru) i `public/tiles/buildings.pmtiles` (ili pokretanje `scripts/build_pmtiles.sh` na serveru).
- [ ] Predaja Petru za deploy najkasnije 10.12.
