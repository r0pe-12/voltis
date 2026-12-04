# emapa_fetch

Jednokratno povlačenje javnih vektorskih slojeva sa [emapa.me](https://emapa.me), uz
pisanu dozvolu vlasnika (TELETEH DOO; vidi
`docs/permissions/emapa-2026-12-04.md`).

Skripta **ne upisuje u bazu**. Samo preuzima sirov `GET` odgovor i pamti ga kao
po jedan fajl po ćeliji u `storage/app/emapa/<sloj>/`. Uvoz u bazu je poseban
korak kasnije.

## Trenutni obim

Automatizovano (pravi GeoJSON):

- `addresses`
- `streets`

Nije u skripti (dolazi iz PMTiles fajla, dodaje se posebno kad potvrdimo URL):

- `parcele`
- `objekti`

## Podešavanje

Napravi `.env.emapa` u korijenu repoa (nije u gitu). Primjer je u
`.env.emapa.example`.

```ini
EMAPA_USER_AGENT=Mozilla/5.0 ...  # realan Chrome UA iz tvog pregledača
EMAPA_COOKIE=cookie1=a; cookie2=b  # cijela "Cookie:" linija iz DevTools (Network → Request headers)
EMAPA_BASE=https://emapa.me
EMAPA_RPS=1
EMAPA_BBOX_CG=18.43,41.85,20.36,43.56
EMAPA_TILE_DEG=0.02
```

### Kako izvući UA i cookie iz Chrome-a

1. Otvori https://emapa.me/ u Chrome-u.
2. DevTools → Network → klikni bilo koji zahtjev ka `emapa.me/api/vector/...`.
3. U „Request Headers" prekopiraj:
   - `User-Agent` → `EMAPA_USER_AGENT`;
   - `Cookie` (cijela linija) → `EMAPA_COOKIE`.

Cookie starija od nekoliko dana može da istekne; skripta će vratiti kod
`3 (hard refusal)` i reći da osvježiš kolačić.

## Pokretanje

```sh
cd scripts/emapa_fetch
uv sync
uv run python -m emapa_fetch --layer addresses,streets -v
```

Napredak po sloju pokazuje `tqdm` traka; log run-a (`.ndjson`) je u
`storage/app/emapa/_log/`.

## Testiranje

```sh
cd scripts/emapa_fetch
uv run pytest
```

Testovi pokrivaju samo mercator pretvaranja i korak ćelije; nemaju mrežu.

## Obećanja koja ne smije prekršiti

- Jedan zahtjev u sekundi (`EMAPA_RPS=1`).
- Jednokratno preuzimanje; povlači se **samo ono čega nema** u izlaznom folderu.
- Bez podataka o vlasnicima ili teretima (te podatke eMapa i ne daje javno).
- Atribucija u aplikaciji i dokumentaciji:
  „© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore".
