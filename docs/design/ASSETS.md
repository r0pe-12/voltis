# Voltis — resursi trećih strana

Spisak svega što nije naš rad, a ulazi u dizajn ili u scenu na sajtu. Prati `MOTION.md` §2.0 (ciljni izgled landinga).

## Pravila

- U scenu smiju samo **CC0** resursi: Poly Haven (teksture, HDRI, modeli), ambientCG (teksture), Kenney (modeli).
- Resurs se upisuje ovdje **prije** nego što fajl uđe u repozitorijum: naziv, izvor (URL stranice resursa), licenca, fajl kod nas, gdje se koristi.
- Ništa iz hakaton prototipa (`github.com/stefanzindovic/voltis`). Bez Google servisa i satelitskih snimaka.
- Podaci sa obaveznom atribucijom (OpenStreetMap, teren, PVGIS, Open-Meteo, eMapa) nijesu CC0; njihove atribucije su u SPEC §18 i u podnožju sajta, a ovdje su navedeni samo radi pregleda.

## 1. CC0 resursi u sceni (teksture, HDRI, modeli)

Stanje 4.12.2026: **još nijedan nije izabran ni preuzet.** Tabela se popunjava tokom implementacije scene; red bez URL-a i licence ne smije u kod.

| Namjena (MOTION §2.0) | Naziv resursa | Izvor (URL) | Licenca | Fajl u repozitorijumu | Koristi se u |
|---|---|---|---|---|---|
| Crijep krova (boja, hrapavost, normal) | — | — | CC0 | — | scena kuće, pogl. 1–6 |
| Malterisani zid | — | — | CC0 | — | scena kuće |
| Drvo (trem, ograda, vrata) | — | — | CC0 | — | scena kuće |
| Tlo: zemlja / trava / šljunak staze | — | — | CC0 | — | scena kuće |
| HDRI za osvjetljenje (svitanje, sumrak, dan), 1k | — | — | CC0 | — | mapa okruženja, ne pozadina |
| Niskopoligonalno drveće i sitni predmeti (ako se ne modeluju ručno) | — | — | CC0 | — | okolina |

Ograničenja iz `MOTION.md` §7: teksture do 1024 × 1024 (KTX2), HDRI 1k, ukupno 3D resursa ≤ 1,5 MB.

## 2. Slike u dizajnu

| Fajl | Šta je | Porijeklo | Napomena |
|---|---|---|---|
| `generated.png`, `generated-1.png` … `generated-6.png` | filmski koncept kadrovi (krug 1) | napravljeni u pen.dev alatom `Generate` (AI), u okviru ovog projekta | ciljni izgled scene; ne nose podatke. `generated-4.png` prikazuje izmišljen reljef i ne koristi se |
| `kadrovi/kadar-1…6-*-1440.jpg`, `-390.jpg` | isti kadrovi pripremljeni za okvire | `scripts/kadar.html` (isijecanje, pretapanje ivice) | bez dodatog sadržaja |
| `kadrovi/kadar-7-crna-gora-*.jpg`, `prototypes/shots/montenegro-film/*` | Crna Gora, filmski kadar, izvori, maske, provjera konture | naš render: `prototypes/montenegro.html` | podaci: vidi dio 3 |
| `prototypes/shots/map-*.png` | snimci mape | naš prototip `prototypes/map.html` | podaci: vidi dio 3 |
| `logo/*.svg` | logo | naš rad | — |

## 3. Podaci sa obaveznom atribucijom (nijesu CC0)

| Podatak | Izvor | Gdje se koristi u dizajnu | Atribucija |
|---|---|---|---|
| Granica Crne Gore, naselja | OpenStreetMap (`data/montenegro-border.geojson`, `data/settlements.geojson`) | Landing 7 | © OpenStreetMap contributors (ODbL) |
| Visine terena | AWS Terrain Tiles (Mapzen; za Evropu EU-DEM, Copernicus) | Landing 7, mapa | Teren: Mapzen / AWS Terrain Tiles, EU-DEM (Copernicus) |
| Podloga mape i zgrade u prototipu | OpenFreeMap / OpenMapTiles, OpenStreetMap | ekrani mape | kao u SPEC §18 |
| Parcela i objekat | eMapa | Detalji krova, Procjena, Moj krov | © eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore |
| Proizvodnja i zračenje | PVGIS 5.3, Open-Meteo | Procjena, Moj krov, Landing 3 i 5 | PVGIS © European Union (EU JRC); Weather data by Open-Meteo.com (CC BY 4.0) |

## 4. Fontovi i biblioteke u prototipima

| Resurs | Licenca | Gdje |
|---|---|---|
| Bricolage Grotesque, IBM Plex Sans, IBM Plex Mono | SIL Open Font License 1.1 | cijeli dizajn |
| three.js r160 (sa CDN-a) | MIT | `prototypes/landing-scene.html`, `montenegro.html`, `krug4-scene.html` |
| MapLibre GL JS 4.7.1 (sa CDN-a) | BSD-3-Clause | `prototypes/map.html` |
| Lucide ikone | ISC | ikone u `voltis.pen` |

Fontovi se na sajtu služe sa našeg domena (bez Google Fonts); prototipi koriste sistemski font ako IBM Plex nije instaliran.
