# Voltis — brief za dizajn (pen.dev)

Ovo je zadatak za dizajn sesiju. Radiš **samo dizajn**: nikakav kod aplikacije, nikakve izmjene van `docs/design/`, nikakav git commit. Kad završiš ili zapneš, javiš orkestratoru (vidi kraj).

## 1. Šta je Voltis

Veb-aplikacija koja za konkretan krov u Crnoj Gori procjenjuje koliko bi struje dao solarni sistem, koliko bi to uštedjelo i za koliko se vraća investicija; poslije ugradnje svaki dan prati očekivano (prognoza), izmjereno (satelit) i stvarno (unos korisnika); za sisteme do 16 kW priprema papire za CEDIS. Studentski projekat, odbrana poslije 11.12.2026.

Prije rada pročitaj:
- `docs/SPEC.md` — naročito §1 (korisnici), §2 (obim), §12 (frontend, ekrani, 3D mapa, chatbot), §13 (CEDIS paket), §18 (atribucije);
- `docs/superpowers/specs/2026-12-04-voltis-design.md` — naročito §6 (koja polja API stvarno vraća), §12 (landing scenario).

## 2. Alat

pen.dev preko `pencil` MCP alata. Prvo `read_skill()`, pa obavezno `pen-schema.md` i `execute.md`, pa vodiči: `guide/landing-page.md`, `guide/web-app.md`, `guide/mobile-app.md`, `guide/design-system.md`, `guide/components.md`, `guide/tailwind.md`, `guide/add-stacked-animations.md`, `scripts-and-shaders.md`, `generate.md`. Poštuj pravila iz skill-a (placeholder na okvirima koji su u izradi, provjera svake sekcije, bez ručno crtanih ilustracija — za 3D kadrove koristi `Generate`).

Radi u novom dokumentu i sačuvaj ga kao `/Users/petar/work/personal/voltis/docs/design/voltis.pen`. Petar gleda canvas uživo, pa neka se napredak vidi rano.

## 3. Šta isporučuješ

### 3.1 Dizajn sistem (prvo)
- **Tokeni:** boje (nekoliko neutralnih + jedan akcenat; tema energije i sunca, ali bez kliše neon/ljubičastih gradijenata), tipografija (Google font koji pouzdano ima č ć š ž đ), razmaci, radijusi, sjenke. Imenuj ih tako da se direktno prevedu u Tailwind v4 CSS varijable.
- **Komponente:** dugmad, input, select, segmentirana kontrola (monofazni/trofazni), klizač i izbor nagiba sa sličicama (10°, 20°, 30°, 40°), izbor tipa krova (ravan, jednovodni, dvovodni), `SourceBadge` + popover izvora (i stanje „nepotvrđeno"), stavka pravila ekspertnog sistema (aktivirano / nije), stat pločica sa izvorom, grafikoni (mjesečni stubići; dnevne tri linije očekivano/izmjereno/stvarno; satna prognoza sa označenim najboljim satima), chat poruke + brzi odgovori (izgled `hero` i `sidebar`), kontrole mape (pretraga, legenda „indikativno", ručka strelice azimuta, dugme za crtanje), poruke greške i stanja („posljednji podatak od …"), zaglavlje, podnožje sa atribucijama.

### 3.2 Ekrani — desktop 1440 i telefon 390
1. **Landing** — 7 poglavlja kao kadrovi (vidi §4).
2. **Mapa** (`/mapa`) — stilizovana 3D maketa grada bez satelitskog snimka (SPEC §12.2): svijetla mirna podloga, ekstrudirane zgrade obojene po potencijalu, bljeđe kad visina nije poznata; stanja: ništa izabrano, izabrana zgrada sa obrisom i strelicom azimuta, crtanje poligona, chat panel otvoren/zatvoren.
3. **Detalji krova** — tip krova, nagib, potrošnja (kWh ili iznos računa), priključna snaga, faze, popust.
4. **Procjena** — godišnja + mjesečna proizvodnja, preporučena snaga sa aktiviranim pravilima, investicija, ušteda, rok povrata, CO₂, svaki broj sa izvorom; dugmad „Sačuvaj i prati" i „Pripremi dokumentaciju".
5. **Prijava** — magic link (unos emaila, „provjeri email").
6. **Moj krov** — prognoza danas/sjutra po satima sa najboljim satima za potrošnju, dnevni grafikon, faktor k i odstupanje prije/poslije kalibracije, vrijeme posljednjeg osvježavanja.
7. **Unos proizvodnje** — jedan dan ručno ili CSV sa pregledom prije upisa.
8. **Dokumentacija (CEDIS)** — čarobnjak; forma za lične podatke sa jasnom porukom da ti podaci ne idu na server; lista koraka sa rokovima.
9. **Izvori** — svi parametri, izvori, datumi, atribucije.
10. **Stanja:** učitavanje, prazno, izvor nedostupan (prikaz posljednjeg podatka sa datumom), zgrada nije nađena → nacrtaj krov.

### 3.3 Specifikacija animacija — `docs/design/MOTION.md`
Za svako landing poglavlje: opseg napretka skrola (0–1), šta se pomjera (kamera, cilj kamere, ugao sunca, objekti), krive i trajanja; DOM otkrivanja na skrol; mikro-animacije u aplikaciji (let mape do zgrade, panel koji klizi, brojevi koji rastu, crtanje grafikona); ponašanje za `prefers-reduced-motion`, za telefon i bez WebGL-a; budžet performansi. Piši tako da programer direktno implementira u React Three Fiber + drei (scena) i `motion` (`useScroll`, DOM), a mapu u MapLibre-u.

## 4. Landing — scenario na skrol

Scena je zakačena preko cijelog ekrana; skrol pokreće priču. Kuća, krov i paneli se u kodu prave od osnovnih oblika, pa ih u pen.dev-u prikaži kao koncept kadrove (`Generate`), sa tekstom i UI-jem preko njih.

| # | Poglavlje | Interakcija |
|---|---|---|
| 1 | zora iznad Podgorice, kuća u polumraku, naslov „Koliko struje može dati tvoj krov?", dugmad „Procijeni krov na mapi" i „Pitaj Voltis asistenta" | kamera prati miš |
| 2 | sunce izlazi i prelazi nebo, sjenke se kreću preko krova | – |
| 3 | „Na koju stranu gleda tvoj krov?" | korisnik okreće kuću; prikaz „koliko struje" se mijenja (jug najviše, sjever skoro upola manje), po PVGIS tabeli iz SPEC §6.1 |
| 4 | paneli dolete na krov, energija teče u kuću i višak u mrežu (neto mjerenje) | hover na panel |
| 5 | „Realno vrijeme": tri linije očekivano/izmjereno/stvarno se crtaju | stvarni podaci demo krova |
| 6 | zelena agenda, CO₂, CEDIS papiri koji se „sami popune" | – |
| 7 | kamera odleti iznad 3D Crne Gore, „Pronađi svoj krov" | vodi na mapu |

Plutajuće dugme za chat je uvijek vidljivo. Bot je **vođen razgovor sa dugmićima brzih odgovora i poljem za adresu**, ne slobodni AI chat; kad dođe do izbora zgrade, korisnik prelazi na mapu i razgovor se nastavlja u bočnom panelu.

## 5. Pravila koja se ne krše

- **Jezik za obične ljude.** Na landingu nema stručnih izraza (azimut, nagib, kWh/kWp, neto mjerenje, kalibracija); u aplikaciji stručni pojam ostaje samo uz kratko objašnjenje običnim riječima.
- **Jezik UI-ja:** crnogorski, latinica, ijekavica („sjutra", „mjesec", „cijena", „procjena"). Pravi tekst iz SPEC-a, bez lorem ipsum-a.
- **Nema izmišljenih brojeva.** Koristi samo brojeve iz SPEC-a (npr. tabela §6.1) ili vidljivo označene primjere („primjer"). Na landingu nema uštede u eurima.
- **Svaki broj ima izvor** (`SourceBadge`).
- **Originalan dizajn.** Ne gledaj i ne kopiraj hackathon prototip (`github.com/stefanzindovic/voltis`) — pravilo SPEC §0.1.
- **Bez Google servisa i brendova**, bez satelitskog snimka na mapi.
- **Responsivno** (telefon i desktop), kontrast AA, vidljiv fokus, `prefers-reduced-motion`.
- **Atribucije** (SPEC §18) u podnožju i na stranici Izvori, uključujući „© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore".
- Dizajn mora biti izvodljiv u React + Tailwind v4 + shadcn (forme i kontrole), React Three Fiber (landing scena) i MapLibre (mapa).

## 6. Javljanje

- Ne pokrećeš druge agente.
- Kad završiš dizajn sistem i prva dva landing poglavlja: `hc send t151 "dizajn: sistem + landing 1–2 gotovi, <kratko>"`, pa nastavi bez čekanja.
- Kad završiš sve ili zapneš: `hc send t151 "<rezultat ili blokada; putanje fajlova; imena glavnih okvira>"`.

## 7. Krug 3 — sve što je na sajtu mora biti u dizajnu, i to stvarno

Sajt se pravi po dizajnu. Zato dizajn ne smije imati ništa što sajt neće prikazati, ni izmišljene prizore.

1. **AI koncept kadrovi napolje.** `generated*.png` se ne koriste ni u jednom okviru koji prikazuje sajt (mogu ostati samo u posebnom okviru „Arhiva koncepata" ili se obrišu).
2. **Prototipi u `docs/design/prototypes/`** — mali samostalni statični HTML fajlovi, biblioteke preko CDN-a samo za prototip (to nije kod aplikacije; aplikaciju kasnije pišu tokovi po njima):
   - `landing-scene.html` — three.js scena kakvu će sajt stvarno imati: kuća, krov, paneli od osnovnih oblika, sunce, sjenke, tok energije. Stanje se bira parametrima (`?ch=3&progress=0.5`), uključujući okretanje kuće u poglavlju 3. Brojevi iz `data/real-data.json`.
   - `map.html` — MapLibre GL: OpenFreeMap podloga stilizovana po našim tokenima, AWS Terrain Tiles teren + hillshade + nebo, 3D zgrade iz OpenFreeMap (OSM) sloja zgrada, izabrana zgrada 2090/144 iz `real-data.json` sa strelicom strane krova. Stanja: ništa izabrano, izabrana zgrada, crtanje, chat otvoren.
   - `montenegro.html` — Landing 7: cijela Crna Gora u 3D sa stvarnim terenom, stvarnom granicom iz OSM-a (sačuvaj kao `data/montenegro-border.geojson`) i svjetlima na stvarnim naseljima iz OSM-a (veličina po broju stanovnika; `data/settlements.geojson`).
   - Bez Google/Mapbox servisa, bez satelitskog snimka; atribucije vidljive (© OpenStreetMap contributors, OpenFreeMap, Mapzen/AWS Terrain Tiles, EU-DEM).
3. **U pen.dev-u** prototipe prikaži kroz `browser` čvorove (lokalni statični server iz `docs/design/prototypes/`, npr. `python3 -m http.server 8765`) i/ili snimcima iz njih umjesto slika na ekranima. Okolina na ekranima mape mora biti stvarna (OSM zgrade oko Aerodromske), ne proceduralna.
4. **Logo** završi (ne „privremen"): jednostavan znak + wordmark, kao SVG u `docs/design/logo/`.
5. **MOTION.md** uskladi sa prototipom scene (iste pozicije kamere, iste vrijednosti po poglavljima).
6. Javljanje kao ranije (`hc send t151`).

## 8. Krug 4 — vizuelni kvalitet (nova sesija)

Petru se trenutni izgled ne sviđa. Krugovi 1–3 su gotovi i u gitu (`voltis.pen`, `MOTION.md`, `prototypes/`, `data/`, `logo/`); sva pravila iz §5 i §7 i dalje važe (stvarni podaci, običan jezik na landingu, sve što ide na sajt mora biti u dizajnu i stvarno).

1. Prvo pregledaj sve što postoji (canvas, prototipi na `http://localhost:8765/prototypes/…` — ako server ne radi, pokreni `python3 -m http.server 8765` iz `docs/design/`).
2. Na canvasu napravi **2–3 različita vizuelna pravca** za landing hero i jedan ekran aplikacije (Procjena), jasno različita (paleta, tipografija, svjetlo i materijali 3D scene, gustina). Koristi i `frontend-design` skill. Petar bira.
3. Javi `hc send t151 "dizajn-z: pravci spremni, <imena okvira>"` i sačekaj Petrov izbor (Petar ti može pisati i direktno u ovoj sesiji).
4. Izabrani pravac primijeni na sve: tokeni, komponente, svi ekrani (1440 i 390), prototipi (scena, mapa, Crna Gora) i njihovi snimci, `MOTION.md`.
5. Ne pokrećeš druge agente; mijenjaš samo `docs/design/`; nema commit-a. Kad završiš: `hc send t151 "<rezultat>"`.

## 9. Kuća u 3D sceni — prioritet

Petru kuća izgleda loše u sva tri pravca. Prije izbora pravca kuća mora izgledati kako treba:

- **Prava kuća, ne kocka sa prizmom:** crnogorska kuća P+1 (ili zgrada po stvarnim mjerama krova 2090/144 iz `data/real-data.json`), malterisana fasada, krov od crijepa sa strehom i debljinom krova, dimnjak, prozori sa okvirima i škurama, balkon sa ogradom, ulaz sa stepenicama, terasa.
- **Materijali i svjetlo:** PBR materijali sa teksturama (crijep, malter, beton, drvo), paneli sa aluminijumskim ramom, ćelijama i staklom koje odsijava; sunce sa mekim sjenkama, HDRI okruženje za odsjaje, ACES tone mapping, ambient occlusion.
- **Okolina:** teren sa travom i dvorištem, ograda, nekoliko stabala, susjedne kuće u pozadini, silueta brda oko Podgorice.
- **Kamera:** kao fotografija (objektiv ~35–50 mm), ne igračka.
- **Dozvoljeni tuđi resursi:** samo CC0 (Poly Haven, ambientCG, Kenney), sa izvorom upisanim u `docs/design/ASSETS.md`; ništa iz hackathon prototipa.
- **Budžet za veb:** teksture do 2K, scena mora ostati brza.
- **Postupak:** prvo samo kuća u `prototypes/krug4-scene.html`; čim prva verzija bude bolja, `hc send t151 "dizajn-z: kuća v1, <putanja snimka>"`. Iteriraj dok Petar ne kaže da je dobra, pa tek onda primijeni na pravce i ekrane.

## 10. Odluka (zamjenjuje §8 i §9): prvi izgled + filmski 3D

Petar je izabrao: **izgled iz prvog kruga + filmski 3D na landingu**. Landing ne mora da liči na aplikaciju — treba da bude „bomba"; aplikaciju poslije pravimo što bliže dizajnu.

1. **Pravci A/B/C → arhiva.** Premjesti ih u okvir „Arhiva · krug 4" (ne briši). §9 (kuća u three.js) se ne radi.
2. **Vizuelni sistem iz prvog kruga ostaje:** ink skala + sunce `#F5A300`, Bricolage Grotesque / IBM Plex Sans / IBM Plex Mono, tokeni i komponente kakvi su bili. Iz krugova 2–3 zadržavamo: stvarne podatke, običan jezik na landingu, završen logo, stvarne snimke mape na ekranima aplikacije.
3. **Landing 1–6:** vrati filmske kadrove (`generated*.png` su vraćeni u `docs/design/`) kao vizuelni sloj poglavlja — to je **ciljni izgled** scene koji implementacija prati što bliže. Možeš ih doraditi ili generisati nove u istom duhu (dramatično svjetlo, crnogorska kuća sa panelima, Podgorica i brda), ali bez lažnih podataka u tekstu i brojevima.
4. **Landing 7 — stvarna Crna Gora, filmski:** pođi od stvarnog prikaza (`prototypes/montenegro.html`, OSM granica, obala, Boka, Skadarsko jezero, naselja) i napravi filmsku verziju preko `Generate` transformacije postojeće slike. Geografija mora ostati tačna — uporedi konturu sa `data/montenegro-border.geojson` prije nego je ostaviš.
5. **Ekrani aplikacije:** prođi ih još jednom da budu što ljepši u ovom stilu (bez mijenjanja podataka i pravila).
6. **MOTION.md:** upiši da su landing kadrovi ciljni izgled; scena u kodu (React Three Fiber) ih prati što bliže, uz CC0 resurse (teksture, HDRI, modeli) upisane u `docs/design/ASSETS.md`.
7. Javljanje: `hc send t151 "<rezultat>"`. Mijenjaš samo `docs/design/`, nema commit-a.
