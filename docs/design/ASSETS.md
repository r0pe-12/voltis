# Voltis — resursi trećih strana

Spisak svega što nije naš rad, a ulazi u dizajn ili u scenu na sajtu. Prati `MOTION.md` §2.0 (ciljni izgled landinga).

## Pravila

- U scenu smiju samo **CC0** resursi: Poly Haven (teksture, HDRI, modeli), ambientCG (teksture), Kenney (modeli).
- Resurs se upisuje ovdje **prije** nego što fajl uđe u repozitorijum: naziv, izvor (URL stranice resursa), licenca, fajl kod nas, gdje se koristi.
- Ništa iz hakaton prototipa (`github.com/stefanzindovic/voltis`). Bez Google servisa i satelitskih snimaka.
- Podaci sa obaveznom atribucijom (OpenStreetMap, teren, PVGIS, Open-Meteo, eMapa) nijesu CC0; njihove atribucije su u SPEC §18 i u podnožju sajta, a ovdje su navedeni samo radi pregleda.

## 1. CC0 resursi u sceni (teksture, HDRI, modeli)

Stanje 11.12.2026: teksture scene kuće su izabrane i preuzete (ambientCG, paket 1K-JPG). U repozitorijum ulaze samo karte hrapavosti i normala kao WebP (`cwebp -q 80`, šljunak `-q 60`; 1024 px za desktop i 512 px za telefon); boju daje materijal, da paleta ostane ona iz kadrova (MOTION §2.0). Zbog budžeta 3D resursa (≤ 1,5 MB po učitavanju) su 11.12.2026 dvije najveće desktop karte ponovo sažete iz postojećeg WebP-a: `plaster-normal-1024.webp` sa `-q 60` (277 → 167 KB) i `gravel-normal-1024.webp` sa `-q 50` (303 → 250 KB). Jedno učitavanje sada povuče: desktop 1.410.095 B (teksture 1024 px 811.158 B + teren i podaci za pogl. 7 598.937 B), telefon 821.393 B (teksture 512 px 222.456 B + isti teren i podaci); `settlements.json` server šalje gzip-om (8,8 KB umjesto 40 KB). Red bez URL-a i licence ne smije u kod.

| Namjena (MOTION §2.0) | Naziv resursa | Izvor (URL) | Licenca | Fajl u repozitorijumu | Koristi se u |
|---|---|---|---|---|---|
| Crijep krova (hrapavost, normal) | Roofing Tiles 006 | https://ambientcg.com/view?id=RoofingTiles006 | CC0 | `public/landing/textures/roof-{normal,roughness}-{1024,512}.webp` | scena kuće: krov, pogl. 1–6 |
| Malterisani zid (hrapavost, normal) | Plaster 001 | https://ambientcg.com/view?id=Plaster001 | CC0 | `public/landing/textures/plaster-{normal,roughness}-{1024,512}.webp` | scena kuće: zidovi |
| Drvo: vrata, trem (normal) | Wood 049 | https://ambientcg.com/view?id=Wood049 | CC0 | `public/landing/textures/wood-normal-{1024,512}.webp` | scena kuće: vrata i trem |
| Tlo: šljunak (normal) | Gravel 022 | https://ambientcg.com/view?id=Gravel022 | CC0 | `public/landing/textures/gravel-normal-{1024,512}.webp` | scena kuće: tlo |
| HDRI za osvjetljenje (svitanje, sumrak, dan), 1k | nije potreban: drei `<Environment>` sa `<Lightformer>`-ima (plan toka landing, „Odluke ovog plana") | — | — | — | mapa okruženja, ne pozadina |
| Niskopoligonalno drveće i sitni predmeti (ako se ne modeluju ručno) | nije potrebno: modelovano u kodu od osnovnih oblika | — | — | — | okolina |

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

Fajlovi u `public/landing/` (landing, poglavlje 7; pravi ih jednom `node resources/js/features/landing/scripts/build-montenegro.ts`, pregledač ne zove AWS). Atribucija je DOM tekst u donjem lijevom uglu scene i u podnožju.

| Fajl | Izvor | Šta je | Atribucija |
|---|---|---|---|
| `public/landing/terrain/montenegro-z9.png` | AWS Terrain Tiles, terrarium z = 9, pločice x 281–285, y 186–190 (`https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/{x}/{y}.png`) | 25 pločica spojenih u jednu visinsku sliku; plavi kanal (dijelovi metra) je 0. Spojena slika 1.280 × 1.280 px ima 2,0 MB, pa skripta piše 640 × 640 px (prosjek svakog bloka 2 × 2, 0,54 MB) | Teren: Mapzen / AWS Terrain Tiles, EU-DEM (Copernicus) |
| `public/landing/data/montenegro-border.geojson` | kopija `docs/design/data/montenegro-border.geojson` (OSM relacija 53296) | granica Crne Gore, 355 tačaka | © OpenStreetMap contributors (ODbL) |
| `public/landing/data/settlements.json` | iz `docs/design/data/settlements.geojson` (OSM `place = city, town, village`) | 1.013 naselja kao `[dužina, širina, stanovnika, ime grada, vrsta]`, 5 decimala | © OpenStreetMap contributors (ODbL) |

## 4. Fontovi i biblioteke u prototipima

| Resurs | Licenca | Gdje |
|---|---|---|
| Bricolage Grotesque, IBM Plex Sans, IBM Plex Mono | SIL Open Font License 1.1 | cijeli dizajn |
| three.js r160 (sa CDN-a) | MIT | `prototypes/landing-scene.html`, `montenegro.html`, `krug4-scene.html` |
| MapLibre GL JS 4.7.1 (sa CDN-a) | BSD-3-Clause | `prototypes/map.html` |
| Lucide ikone | ISC | ikone u `voltis.pen` |

Fontovi se na sajtu služe sa našeg domena (bez Google Fonts); prototipi koriste sistemski font ako IBM Plex nije instaliran.
