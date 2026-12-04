# emapa_browser

Pokreće Chromium kroz Playwright i iz njega povlači `/api/vector/addresses` i
`/api/vector/streets` sa `emapa.me`. Vlasnik portala (TELETEH DOO) je pisanim
putem odobrio ovaj način pristupa — vidi
`docs/permissions/emapa-2026-12-04.md`.

Zašto Playwright, a ne jednostavan `curl` ili `httpx`? Server iza Cloudflare-a
provjerava i TLS otisak, pored kolačića. Pravi Chrome prolazi, drugi klijenti ne.

## Pokretanje

```sh
cd scripts/emapa_browser
npm install
npx playwright install chromium --with-deps
node fetch.mjs --list              # koji su gradovi u planu
node fetch.mjs                     # pokreće cijelu listu
node fetch.mjs --area podgorica    # samo jedan grad
```

Izlaz ide u `storage/app/emapa/<sloj>/<grad>_<bbox>.geojson`. Log run-a je u
`storage/app/emapa/_log/run-*.ndjson`.

## Obećanja koja ne smije prekršiti

- Jedan zahtjev u sekundi (`GAP_MS = 1000`).
- Resume: fajl koji već postoji se preskače.
- Nema upisa u bazu. Uvoz radi odvojeni Laravel korak kasnije.
- Nema podataka o vlasnicima, teretima, ni parcele i objekata (koji dolaze iz
  PMTiles fajla).

## Šta nije ovdje

- Parcele i objekti (konture objekata) idu u PMTiles. Dodajemo ih posebno
  kad potvrdimo tačnu URL adresu tog fajla.
- Uvoz u Postgres i PostGIS tabele. Taj korak je komanda `php artisan
  voltis:import-emapa` koja čita fajlove iz `storage/app/emapa/`.
