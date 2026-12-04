# emapa_browser

Jednokratno preuzimanje adresa i ulica sa [emapa.me](https://emapa.me), uz pisanu
dozvolu vlasnika (TELETEH DOO; vidi `docs/permissions/emapa-2026-12-04.md`).

**Status:** urađeno 4.12.2026. za 8 područja (Podgorica, Nikšić, Bar, Herceg Novi,
Budva, Berane, Kolašin, Žabljak). Rezultat je u `storage/app/emapa/` (van gita).
Agenti ovu skriptu ne pokreću; uvoz u bazu radi `php artisan voltis:import-emapa`.

## Zašto konzola pravog Chrome-a

- Klijenti van pregledača (curl, httpx) dobijaju Cloudflare 403.
- Playwright / headless Chrome eMapa sama odbija kao „ugrađeni pregledač".
- Kod pokrenut u DevTools konzoli običnog Chrome-a radi kao i njihova mapa.

## Ponovno pokretanje (npr. za nova područja)

1. Otvori https://emapa.me u Chrome-u, DevTools → Console.
2. Po potrebi dopuni niz `AREAS` u `console-snippet.js`.
3. Zalijepi cijeli fajl u konzolu, Enter. Tab drži u prvom planu.
4. Po završetku svakog područja Chrome preuzme dva fajla u `~/Downloads`:
   `voltis-emapa-<područje>-addresses.ndjson` i `...-streets.ndjson`.
   (Ako Chrome pita za „višestruko preuzimanje", dozvoli.)
5. Prebaci ih u projekat:
   ```sh
   mv ~/Downloads/voltis-emapa-*.ndjson storage/app/emapa/
   ```

Prekid u toku: `window._voltisEmapa.abort()`.

## Format fajlova

Jedna linija = jedna ćelija:

```json
{"bbox": "x0,y0,x1,y1", "body": "<GeoJSON FeatureCollection kao string>"}
```

- `bbox` je u EPSG:3857 metrima.
- Geometrija feature-a je WGS-84 (lon, lat).
- `addresses`: `Point`, `properties: {"address": "Podgorica, Ulica ... 45", "number": "45"}`.
- `streets`: `MultiLineString`, `properties: {"id": ..., "name": "..."}`.
- Susjedne ćelije mogu vratiti isti feature; uvoz radi dedup.

## Obećanja vlasniku

- Najviše 1 zahtjev u sekundi.
- Jednokratno; ponovno samo uz novo odobrenje.
- Bez podataka o vlasnicima i teretima.
- Atribucija: „© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore".
