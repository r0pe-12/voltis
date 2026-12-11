# Voltis — specifikacija animacija

Prati dizajn u `docs/design/voltis.pen`. Namijenjeno tokovima `landing`, `map`, `assess-ui`, `monitoring-ui`, `chat`, `cedis-pack`.
Tehnika: React Three Fiber + drei (landing scena), `motion` (`useScroll`, DOM), MapLibre GL JS (mapa).

> Scena, mapa i Crna Gora postoje kao radni prototipi u `docs/design/prototypes/` (`landing-scene.html`, `map.html`, `montenegro.html`). Vrijednosti u ovom dokumentu su iste kao u njima; ako se razlikuju, važi prototip. Pokretanje: iz `docs/design/` → `python3 -m http.server 8765`, pa `http://localhost:8765/prototypes/…`. Prototipi važe za geometriju, raspored, opsege skrola, kameru i interakciju.
>
> **Izgled landinga određuju filmski kadrovi** (odluka BRIEF §10): okviri `Landing 1–7` u `voltis.pen` nose kadrove iz `kadrovi/` i to je ciljni izgled scene. Scena u kodu (React Three Fiber) ih prati što bliže — vidi §2.0. Gdje se prototip i kadar razlikuju u izgledu (svjetlo, materijali, boje, atmosfera), važi kadar; gdje se razlikuju u ponašanju (opsezi, trajanja, interakcija), važi ovaj dokument.

## 1. Tokeni kretanja

Isti su kao varijable u `voltis.pen` i idu u `@theme` kao CSS varijable.

| Token | Vrijednost | Gdje |
|---|---|---|
| `--ease-out` | `cubic-bezier(0.22, 1, 0.36, 1)` | ulazak elemenata, paneli, brojevi |
| `--ease-in-out` | `cubic-bezier(0.65, 0, 0.35, 1)` | kamera između poglavlja, prelazi stanja |
| `--duration-fast` | 150 ms | hover, popover, tooltip |
| `--duration-base` | 250 ms | paneli, poruke, tabovi |
| `--duration-slow` | 600 ms | otkrivanje sekcija, crtanje grafikona |

Pravila:
- Animira se samo `opacity` i `transform` (i `pathLength`/`stroke-dashoffset` na SVG-u). Nikad `width`, `height`, `top`, `left`.
- Prsten fokusa se ne animira. Ništa ne treperi brže od 3 puta u sekundi.
- Tekst i dugmad su u DOM-u i rade bez 3D-a i bez JavaScript animacija.

## 2. Landing — arhitektura

```
<main>
  <section ref={story} style={{ height: "700vh" }}>      // 7 poglavlja × 100vh (telefon: 100svh)
    <div className="sticky top-0 h-screen">               // zakačeno
      <Canvas frameloop="demand" dpr={[1, 2]} />          // scena, lijeno učitana
      <ChapterOverlay />                                  // DOM: tekst, kontrole, grafikon
      <ChapterNav />  <ChatFab />
    </div>
  </section>
  <Footer />                                              // normalan skrol poslije priče
</main>
```

- `const { scrollYProgress } = useScroll({ target: story, offset: ["start start", "end end"] })`.
- Izglađivanje: `const p = useSpring(scrollYProgress, { stiffness: 120, damping: 30, mass: 0.4 })`.
- Scena čita `p.get()` u `useFrame`; na promjenu `p` zove se `invalidate()` (zato `frameloop="demand"`).
- Navigacija poglavlja (7 tačaka desno) su dugmad: klik skroluje na početak opsega (`behavior: "smooth"`, a uz reduced motion `"auto"`).
- Na vrhu stranice postoji link „Preskoči priču" koji vodi na `/mapa`.

### 2.0 Ciljni izgled: filmski kadrovi

Svako poglavlje ima kadar koji pokazuje kako scena treba da izgleda na sredini svog opsega. Kadrovi 1–6 su koncept slike (`generated*.png`, pripremljene alatom `scripts/kadar.html` u `kadrovi/`); kadar 7 je render stvarnih podataka (`prototypes/montenegro.html?look=film`).

| # | Kadar (1440 / 390) | Izvor | Šta scena u kodu mora da pogodi |
|---|---|---|---|
| 1 | `kadrovi/kadar-1-zora-1440.jpg` / `-390.jpg` | `generated-3.png` | noć pred svitanje: hladno plavo tlo, narandžasta traka zore iza brda, jedan topao prozor i sjaj dimnjaka, staza do vrata, zvijezde jedva vidljive |
| 2 | `kadrovi/kadar-2-sunce-i-sjenke-…` | `generated.png` | plavosivi sumrak, **sunčev disk** u boji `sun-500` i tanak luk njegove putanje, slojevi brda u izmaglici, kuća još bez panela, postolje sa presjekom tla |
| 3 | `kadrovi/kadar-3-strana-krova-…` | `generated-5.png` | kuća na okruglom postolju sa podjelom po stepenima, praćena strana krova u `sun-500`, kamera bliže i više, planine iza |
| 4 | `kadrovi/kadar-4-paneli-i-tok-energije-…` | `generated-6.png` | paneli na krovu i paneli koji dolijeću, svijetleća linija energije krov → zid → tlo → stub, topli prozori |
| 5 | `kadrovi/kadar-5-realno-vrijeme-…` | `generated-2.png` | tamna noć, paneli, satelit i niski oblaci iznad kuće, planine |
| 6 | `kadrovi/kadar-6-zelena-agenda-…` | `generated-1.png` | dan: zeleno tlo i drveće, tirkizno nebo, topao trem, paneli |
| 7 | `kadrovi/kadar-7-crna-gora-…` | `montenegro.html?look=film` | stvarni reljef, granica, obala, Skadarsko jezero i naselja; nisko toplo sunce sa strane mora, sjenke reljefa (§2.4) |

Pravila:
- **Kompozicija:** kuća (ili zemlja) je u desnom dijelu kadra, lijeva trećina je mirna i tamna (`ink-950`) jer nosi tekst. Na telefonu je predmet u gornjih 55 % ekrana.
- **Svjetlo i boja:** jedan topao izvor (`sun-500` / `#FFB35C`) naspram hladne plave osnove iz ink skale. Meke sjenke (PCSS ili `AccumulativeShadows` iz drei), ambijentalna okluzija, blaga izmaglica u daljini, sjaj (`Bloom`) samo na prozorima, liniji energije, suncu i svjetlima naselja, vinjeta. Dubinska oštrina samo na desktopu i samo blago.
- **Materijali:** mat PBR materijali sa finom hrapavošću (zid, crijep, drvo, tlo, staklo panela) umjesto ravnih boja iz prototipa. Teksture, HDRI i gotovi modeli smiju biti samo CC0 (Poly Haven, ambientCG, Kenney) i svaki se upisuje u `docs/design/ASSETS.md` prije nego uđe u repozitorijum.
- **Kuća:** crnogorska porodična kuća (dvovodni krov sa crijepom, malterisani zidovi, dimnjak, trem) po mjerama iz §2.1; niskopoligonalni stil kadrova se zadržava za okolinu (drveće, brda, susjedi).
- **Tekst i brojevi nijesu u slici.** Sve što se čita je DOM preko scene. Kadrovi ne nose podatke; brojevi dolaze iz `data/real-data.json` i `parameters`.
- **Provjera:** za svako poglavlje se snimak scene iz koda (isti prozor 1440 × 900 i 390 × 844, sredina opsega) stavlja pored kadra; razlike u kompoziciji, svjetlu i paleti se ispravljaju prije nego poglavlje važi kao gotovo.
- Okvir `Landing 3 · Strana krova · stanje Istok · 1440` koristi isti kadar; razlika stanja je u DOM-u (etiketa, procenat, trake), a u kodu se kuća okreće (§2.5).

### 2.1 Scena (jedinice su metri, Y je gore, jug je +Z, istok je +X)

Prototip: `prototypes/landing-scene.html?ch=1…6&progress=0…1&side=jug|jugoistok|istok|sjever` (ili `?p=0…1`). Prototip je od osnovnih oblika i daje **raspored i mjere**; izgled (materijali, svjetlo, atmosfera) dolazi iz kadrova u §2.0.

| Objekat | Geometrija | Napomena |
|---|---|---|
| Kuća | kutija 8 × 3 × 6, zidovi `#E9EDF3`, mat, ravno sjenčenje | u ishodištu, grupa `house` |
| Krov | dvije ploče 8,7 × 0,18 × 4,0 pod 30°, sljeme po X, zabati su trouglovi | ploha ka +Z je „strana krova" koja se prati |
| Prozori | 3 ploče sa `emissive #FFB35C` | svijetle u pogl. 1 (1,6), gase se do `t = 0,2` pogl. 2, opet 0,9 od pogl. 4 |
| Susjedi | 3 umanjene kuće (0,55–0,7) | statični |
| Drveće | 8 kupa (6 stranica) na valjku | u pogl. 6 `scale` 0,9 → 1 i zelenija boja |
| Tlo | valjak r = 22, visina 0,6, boja `#3A4A6B` (pogl. 6: `#3F6B4F`) | prima sjenke |
| Planine | 6 kupa (5 stranica) na 90–110 m, boja `ink-800` | u magli |
| Postolje (pogl. 3) | prsten r 10,4–11,6 + 72 crtice (`InstancedMesh`) | `opacity` po `t`, vidi 2.2 |
| Strelica strane krova (pogl. 3) | ploča 0,28 × 2,6 + kupa, `sun-500`, na tlu ispred plohe | dijete grupe `house`, okreće se sa kućom |
| Paneli (pogl. 4+) | 10 instanci 1,45 × 0,06 × 1,62, tamnoplavi, raspored 5 × 2 | dijete grupe `house` |
| Tok energije | cijev r = 0,05, `emissive sun-500`, krov → zid → tlo → stub | crta se preko `setDrawRange` |
| Stub mreže | valjak 7,2 m + 2 prečke na (12, 0, 6,5) | vidljiv od pogl. 4 |
| Satelit (pogl. 5) | kutija + 2 pločice na visini 17 | klizi po X |

Svjetla: jedan `DirectionalLight` (sunce, sjenka 2048, telefon 1024; `bias −0,0002`, `normalBias 0,09`) i jedan `HemisphereLight`. `ACESFilmicToneMapping`, ekspozicija 1,25. Magla `Fog(boja dna neba, 50, 170)`.
Nebo nije u WebGL-u: platno je providno (`alpha: true`), a iza njega je DOM element sa `linear-gradient` (+ `radial-gradient` za sjaj zore na desnoj ivici horizonta).

**Kadar:** kamera `fov 35` gleda u kuću; da kuća stoji u desnoj polovini, pomjera se prozor pogleda: `camera.setViewOffset(w, h, −0,2 w, 0,02 h, w, h)`. Na telefonu `fov 58` i `setViewOffset(w, h, 0, 0,2 h, w, h)` (kuća u gornjem dijelu).

### 2.2 Poglavlja i opsezi napretka

`p` je izglađeni napredak 0–1. Lokalni napredak poglavlja: `t = clamp((p − početak) / (kraj − početak), 0, 1)`.
Položaj kamere se interpolira između ključnih kadrova na granicama poglavlja, krivom `--ease-in-out`; cilj kamere je kuća.

| # | Opseg `p` | Okvir u dizajnu | Kamera na početku → cilj | Sunce: azimut (kompas), elevacija, jačina | Objekti | DOM |
|---|---|---|---|---|---|---|
| 1 | 0,00–0,12 | `Landing 1 · Zora · 1440` | (22, 9, 25) → (0, 2, 0) | 95°, −6° → 2°, 0,4 → 1,4 (ispod 0° svjetlo 0,05) | prozori svijetle; nebo `#070C17 → #1B2740`, sjaj zore 0,45 → 1 | naslov, uvod i dugmad vidljivi odmah, bez čekanja |
| 2 | 0,12–0,28 | `Landing 2 · Sunce i sjenke · 1440` | (20, 11, 24) → (0, 2, 0) | 95° → 265°, `lerp(2, 8, t) + 52·sin(πt)`, 3,2 | sjenke prelaze preko krova i tla; prozori se gase do `t = 0,2`; nebo `#1B2740 → #6C7FA0` | vremenska traka 06:00–18:00 prati `t`; tri stavke sa izvorima |
| 3 | 0,28–0,44 | `Landing 3 · Strana krova · 1440` | (14, 15, 19) → (0, 2, 0) | 180°, 45°, 3,2 | postolje `opacity = clamp(t/0,15)·clamp((1−t)/0,1)`; praćena ploha krova `sun-500`; strelica na tlu; kuća se okreće sa skrolom jug → jugoistok → istok → sjever (2.5) | kartica: strana krova, procenat, trake |
| 4 | 0,44–0,60 | `Landing 4 · Paneli i tok energije · 1440` | (17, 10, 21) → (0, 2, 0) | 238°, 16°, 2,2 | paneli dolijeću (2.6); tok energije `t` 0,5–0,85; stub | čvorovi Krov → Kuća → Mreža; tooltip panela |
| 5 | 0,60–0,74 | `Landing 5 · Realno vrijeme · 1440` | (21, 8, 24) → (0, 2,6, 0) | 205°, 32°, 2,0 | satelit `x = −16 + 6t`; nebo `#070C17 → #16223A` | grafikon (2.7) |
| 6 | 0,74–0,88 | `Landing 6 · Zelena agenda · 1440` | (19, 9, 22) → (0, 2,2, 0) | 130°, 34°, 3,2 | tlo i drveće prelaze u zeleno (`t` 0–0,4); hemisfera sa zelenim tlom; nebo `#16283D → #3E6B73` | kartice CO₂ i CEDIS (2.8) |
| 7 | 0,88–1,00 | `Landing 7 · Crna Gora iz vazduha + podnožje · 1440` | vidi 2.4 | usmjereno svjetlo (−60, 55, 40), `#FFE3A3`, 3,0 | stvarni teren, granica, naselja | naslov na `t = 0,5`, dugmad na `t = 0,65` |

Boja neba se pretapa u sljedeće poglavlje u posljednjih 20 % opsega. Boja sunca: `#FFB35C` (nisko) → `#FFF4E0` (od 25° naviše).
Sunce svakog poglavlja (2–6) preuzima položaj i jačinu od kraja prethodnog u prvih 35 % opsega (`--ease-in-out`, azimut kraćim putem), pa se svjetlo i sjenke nikad ne skoknu na granici (npr. 2 → 3: nisko zapadno sunce → visoko južno). Stub mreže u pogl. 4 izrasta iz tla (`scale.y` 0 → 1, `t` 0–0,25, `--ease-out`).
Prelaz teksta između poglavlja: izlazni blok `opacity 1 → 0`, `y 0 → −12` u posljednjih 0,02 opsega; ulazni `opacity 0 → 1`, `y 16 → 0` u prvih 0,03. Dva bloka se nikad ne vide u isto vrijeme.

### 2.3 Sunce

- Smjer: `(cos(el)·sin(az), sin(el), −cos(el)·cos(az))`; `DirectionalLight.position = smjer × 60`, cilj je ishodište.
- Usmjereno svjetlo se kreće kao gore; sjenke prelaze preko krova i tla i prate vremensku traku u DOM-u.
- **Poglavlje 2 prikazuje sunčev disk i luk putanje** (kadar 2): disk je emisiona kugla u boji `sun-500` sa sjajem, a luk tanka linija bijele boje 25 %. Disk ide po luku od lijevog do desnog kraja dok `t` ide 0 → 1, u ravni iza kuće okrenutoj kameri (to je znak za „kretanje sunca", ne astronomski položaj; svjetlo i dalje dolazi iz smjera iz formule). U ostalim poglavljima disk nije u kadru.
- Ovo je stilizovan prikaz, ne proračun. Stvarni položaj sunca računa pv-engine i ne prikazuje se na landingu.

### 2.4 Crna Gora (poglavlje 7)

Prototip: `prototypes/montenegro.html?progress=0…1&look=film` (bez `look=film` je raniji, ravni izgled). Ciljni izgled: `kadrovi/kadar-7-crna-gora-1440.jpg` i `-390.jpg`. Na sajtu (11.12.2026) teren prototipa (pločice z 9, ~225 m) zamijenjen je pravim reljefom od 30 m sa bojom tla iz podataka; raspored, kamera, granica i naselja ostaju kao u prototipu. Sve su stvarni podaci:

| Sloj | Izvor | Kako |
|---|---|---|
| Teren | Copernicus DEM GLO-30 (30 m) i njegova maska vode, ESA WorldCover 2021 (10 m) → `scripts/build_montenegro_relief.py` | mreža 1.024 × 1.024 (telefon 512) iz visinske slike 2.048 px (telefon 1.024), širina 100 jedinica, okvir pločica z 9 x 281–285, y 186–190; visina = metri / 2.870 × 3 (trostruko naglašeno); bilinearno između piksela |
| Boja i svjetlo | ispečeni reljef 8.192 px (~35 m/px; telefon 4.096) | boja tla po klasi WorldCovera (šuma, kamen, polja, naselja, snijeg); sunce `#FFC27A` iz smjera (−84, ·, 44), visina 21°, Lambert + bačene sjenke iz punog 30 m modela (2,2× naglašeno); nebo `#6C8FD6` sa zaklonom dolina; more, jezera i rijeke iz maske vode GLO-30; van granice tamno plavo; materijal bez svjetla (`MeshBasicMaterial`), bez tonskog mapiranja |
| Granica | `data/montenegro-border.geojson` (OSM, 355 tačaka) | cijev r = 0,1 u boji `sun-400`, 0,22 iznad terena; crta se samo kopneni dio (obalu daje teren) |
| Naselja | `data/settlements.geojson` (OSM `place = city, town, village`; 1.013 tačaka) | `Points` sa aditivnim sjajem; veličina `min(9, 0,9 + √stanovnika / 48)`, bez podatka 0,7 (selo) ili 1,2 |
| Nazivi | 7 gradova (`place = city`) | DOM etikete, `opacity = (e − 0,6) / 0,4` |

Obrada slike: sjaj `UnrealBloomPass(0,5, 0,7, 0,9)` na desktopu; vinjeta i zrno su DOM sloj preko platna. Svjetlo, sjenke i boja su u ispečenom reljefu, pa scena nema svjetala ni mape sjenki; ivice van granice gube visinu od 34 do 49 jedinica od središta (reljef se tu pretapa u noć `#060B15`), magla `Fog(#060B15, 118, 215)`.

Učitavanje (bez trzanja pri prelazu 6 → 7): radnik (`montenegro/terrain-worker.ts`) dekodira visine i reljef, puni masku granice i pravi mrežu; reljef ide na GPU u trakama od 256 redova, jedna traka po sličici (`texSubImage2D` u unaprijed zauzet `texStorage2D`), mipmape na kraju; mreža se crta tek kad je reljef cijeli gore.

- Raspored (desktop): zemlja je u desnom dijelu kadra — `camera.setViewOffset(w, h, −0,17 w, −0,02 h, w, h)` — a naslov, opis i dugmad su lijevo, kao u poglavljima 1–6. Na telefonu nema pomjeraja: naslov gore, zemlja u sredini, dugmad ispod.
- **Tačnost geografije:** kadar se poredi sa maskom kopna unutar OSM granice (`montenegro.html?mask=1`, ista kamera) alatom `scripts/provjera-konture.html`. Stanje 4.12.2026: desktop 100,0 % piksela linije granice leži na ivici maske (do 10 px na širini 2.880), telefon 97,5 % (do 4 px na širini 1.170); svijetlog kopna van maske nema (0,00 % i 0,13 %). Svaka nova verzija kadra (i eventualna obrada kroz `Generate`) mora proći istu provjeru prije upotrebe.
- Obrada kroz pen.dev `Generate` (zamjena pozadine nad `prototypes/shots/montenegro-film/izvor-solo-*.png`) je zatražena, ali čeka limit generisanja na nalogu; zahtjevi stoje u okviru `Landing 7 · izvor i provjera konture`. Ciljni izgled do tada (i ako obrada ne prođe provjeru) je render `look=film`.
- Kamera (`fov 30`, telefon 44): od pogleda nad Podgoricom `(x_P, 18, z_P + 26)` (dovoljno visoko da se reljef čita) do `(4, 82, 74)` (telefon `(−3,7, 118, 84)`, cilj `(−5,7, 0, 2)`: gradovi stoje gdje i u `kadar-7-…-390` / `landing-7-crna-gora-390`, do ±4 px), cilj od Podgorice ka `(2, 0, 6)`; `e = easeInOut(t)`; let traje `t` 0,2–1. Telefon nema sjaj (§7), pa mu je ekspozicija 1,32 umjesto 1,2.
- Prelaz iz scene kuće (vezan za skrol, bez reza): u `t` 0–0,3 poglavlja 7 kamera kuće se diže unazad i naviše (do `(30, 32, 38)`, cilj `(0, 0, 0)` na `t = 0,3`), magla se zatvara, a nebo, magla i platno kuće se pretapaju u noć `#060B15` (pozadina Crne Gore). Platno Crne Gore ulazi preko toga `opacity` 0 → 1 za `t` 0,2–0,38 (`--ease-in-out`); od `t = 0,38` scena kuće se ne crta.
- Zastor iza teksta (desktop) je jači nego u poglavljima 1–6 na lijevoj ivici (`ink-950` 90 % → 60 % na 27 % → 0 na 44 %), jer naslov ulazi dok je reljef još pod njim.
- Na sajtu se reljef i visinska mapa prave jednom skriptom `scripts/build_montenegro_relief.py` (ASSETS §3); pregledač ne zove AWS.
- Nazivi gradova: IBM Plex Sans 600, 12 px, bijeli sa tamnim oreolom; na telefonu se naziv gasi u pojasu 66–69 % visine ekrana, da se ne vidi kroz tekst i dugmad ispod zemlje (kao u `landing-7-crna-gora-390`).
- Atribucija je DOM tekst u donjem lijevom uglu scene (sloj `Atribucija scene`), ne dio slike: „© OpenStreetMap contributors · Reljef: Copernicus WorldDEM-30 © DLR e.V. 2010–2014, © Airbus Defence and Space GmbH 2014–2018, COPERNICUS (EU, ESA) · Tlo: © ESA WorldCover 2021, Copernicus Sentinel (CC BY 4.0)"; pune obavezne rečenice obje licence su u podnožju i na `/izvori`.
- Dugme „Otvori mapu" vodi na `/mapa`; prelaz stranice je običan.

### 2.5 Poglavlje 3 — „Na koju stranu gleda tvoj krov?"

Jezik je za obične ljude: nema riječi azimut, nagib ni kWh/kWp. Skrol okreće kuću kroz strane, korisnik je može okrenuti i sam, a prikaz „koliko struje" se mijenja.
Procenti se računaju iz PVGIS tabele (SPEC §6.1, red za 30°) u odnosu na jug; tabela je podatak iz `parameters`/fixture-a, ne iz koda:

| Strana krova | kWh/kWp (ne prikazuje se) | Prikaz | Rotacija grupe `house` oko Y |
|---|---|---|---|
| Jug | 1.402 | 100 % | 0° |
| Jugoistok | 1.325 | 95 % | −45° |
| Istok | 1.123 | 80 % | −90° |
| Sjever | 767 | 55 % | 180° |

Rotacija je oko Y u stepenima, kao u prototipu (`SIDES`).

- Nema kontrole za nagib (izbačena). Krov u sceni ima stalan nagib.
- **Prevlačenje:** horizontalni pomak pokazivača okreće kuću (0,4° po pikselu). Na puštanje se kuća „zakači" na najbližu stranu iz tabele: opruga `stiffness 260, damping 28`.
- **Segmenti „Strana krova":** klik okreće kuću na tu stranu (ista opruga). To je radio grupa; strelice lijevo/desno mijenjaju izbor.
- **Veliki broj (procenat):** brojač sa stare na novu vrijednost, 400 ms, `--ease-out`, `tabular-nums`; ispod piše „struje u odnosu na jug".
- **Trake:** četiri trake (jug, jugoistok, istok, sjever); izabrana je u boji `sun-500`, ostale bijele 45 %. Širina preko `scaleX`.
- **Etiketa u sceni:** „KROV GLEDA NA JUG / JUGOISTOK / ISTOK / SJEVER"; tekst se mijenja uz `opacity` prelaz 150 ms.
- **Praćena ploha i strelica:** ploha krova koja se prati je u boji `sun-500`, a na tlu ispred nje je strelica iste boje. Sunce stoji na jugu, pa je ploha jarka kad gleda na jug i u sjenci kad gleda na sjever — razlika se vidi i bez brojeva.
- **Skrol okreće kuću:** kuća se ne okreće sama (nema vremenske animacije ni demoa); okret prati izglađeni napredak `p` kroz poglavlje (lokalni `t`), skrol naprijed okreće, skrol nazad vraća. Ključne tačke `t → okret`: 0–0,15 jug (0°, dok izlazi postolje), 0,33–0,40 jugoistok (−45°), 0,58–0,65 istok (−90°), 0,85–1 sjever (−180°, isti smjer okretanja); između njih `--ease-in-out`, pa kuća kratko stoji na svakoj strani da se kartica pročita. Kartica, etiketa i radio dugmad prate stranu najbližu trenutnom okretu.
- **Ručni okret se dodaje skrolu:** prevlačenje i segmenti mijenjaju okret korisnika koji se sabira sa okretom od skrola (segment: okret korisnika preuzme razliku do izabrane strane kraćim putem, ista opruga). Dalji skrol nastavlja da okreće od toga. `touch-action: pan-y` na platnu da vertikalni skrol uvijek radi.
- Izlaz iz poglavlja: zbirni okret na kraju poglavlja (skrol + korisnik) se zadržava i u prvih 30 % poglavlja 4 se kraćim putem vraća na jug (`--ease-in-out`); pri skrolu nazad u posljednjih 15 % poglavlja 2 kuća se isto tako okreće ka okretu sa početka poglavlja 3. Kuća nikad ne skače.
- Kadar `/?still=3&side=…` (§4, §6): kuća stoji okrenuta na zadatu stranu (okret korisnika poništi okret od skrola u sredini poglavlja).
- Okviri: `Landing 3 · Strana krova · 1440`, `Landing 3 · Strana krova · stanje Istok · 1440`, `Landing 3 · Strana krova · 390`.

### 2.6 Poglavlje 4 — paneli i tok energije

- Panel `i` (0–9) leti od `(x_i + 0,9·(i mod 5 − 2), 9 + 0,6 i, z_i − 4)` sa rotacijom `(0,6, 0,4 i, 0,3)` do svog mjesta na krovu (rotacija `(30°, 0, 0)`).
- Lokalni prozor panela: `t_i = clamp((t − 0,04 i) / 0,3, 0, 1)`, kriva `--ease-out`; u letu `scale = 1 + 0,04·sin(π t_i)`.
- Linija energije: `dashOffset` od pune dužine do 0 za `t` 0,5–0,85. Poslije toga crtice teku (vremenski, 1,2 s po ciklusu), prema kući pa prema stubu.
- Hover (desktop) ili dodir (telefon) na panel: `emissive` 0 → 0,35 za 150 ms; DOM tooltip `opacity` + `y 4 → 0`, 150 ms. Položaj tooltipa: projekcija centra panela na ekran.

### 2.7 Poglavlje 5 — tri linije

- Podaci: `GET /api/public/showcase` (dnevni zbirovi očekivano i izmjereno; u dizajnu su stvarni podaci iz `data/real-data.json`, `monitoring.daily`). Linija „stvarno" postoji u legendi („dodaješ ti"), ali se ne crta dok nema unosa. Današnji izmjereni zbir je „dan u toku": šuplja tačka i tačkasta spojnica, ne puna linija. Dok se učitava: skelet grafikona; ako izvor ne odgovori: poruka i posljednji podatak sa datumom.
- Crtanje: `pathLength 0 → 1` vezano za `t`: očekivano `t` 0,10–0,55, izmjereno 0,18–0,63; ako postoji i stvarno: 0,26–0,71, a tačke `scale 0 → 1` kad linija stigne do njih.
- Čip „osvježeno u HH:MM" se ne animira.

### 2.8 Poglavlje 6 — papiri koji se sami popune

| `t` | Šta se dešava |
|---|---|
| 0,10 | kartica CO₂ i kartica CEDIS ulaze (`opacity`, `y 16 → 0`, razmak 70 ms) |
| 0,25 | red 153-DEV-001: ikonica → „popunjeno" (kvačica `scale 0,6 → 1`, 200 ms) |
| 0,30–0,60 | red 153-DEV-002: traka napretka `scaleX 0 → 1` |
| 0,60 | red 153-DEV-002 → „popunjeno"; red Prilog 1 kreće |
| 0,60–0,80 | red Prilog 1: traka `scaleX 0 → 1`, pa „popunjeno" |

Uz karticu CO₂ nema brojača dok je emisioni faktor nepotvrđen; prikazuje se oznaka „faktor nepotvrđen".

### 2.9 Kamera prati miš (poglavlje 1)

- `yaw = ±4°`, `pitch = ±2°` iz normalizovanog položaja pokazivača; prigušenje `damp(current, target, 4, delta)`.
- Jačina efekta pada linearno od `p = 0,06` do 0 na `p = 0,12`.
- Isključeno na uređajima bez miša (`(hover: none)`) i uz reduced motion.

### 2.10 Chat na landingu

- Plutajuće dugme je uvijek vidljivo (desktop: pilula „Pitaj Voltis"; telefon: krug).
- Otvaranje `ChatPanel variant="hero"`: `opacity 0 → 1`, `scale 0,96 → 1`, `transform-origin` donji desni ugao, 200 ms `--ease-out`. Zatvaranje 150 ms.
- Poruka bota: tri tačke 500 ms, pa balon `opacity` + `y 8 → 0` (200 ms). Brzi odgovori ulaze sa razmakom 40 ms.
- Kad razgovor stigne do izbora zgrade: panel se zatvara (150 ms), ide navigacija na `/mapa`, tamo se otvara `sidebar` (vidi §3.2). Stanje je u `useChatStore` (`sessionStorage`).
- Dok je panel otvoren, skrol priče radi normalno; panel ne hvata točkić osim iznad svoje liste poruka.

## 3. Aplikacija — mikro-animacije

### 3.1 Mapa (`/mapa`, MapLibre)

Prototip: `prototypes/map.html?state=browse|selected|draw|missing|chat` (parametri `padT`, `padR`, `padB`, `zoom`, `pitch`, `bearing`).
Podloga je OpenFreeMap „positron" prebojena našim tokenima; teren i sjenčenje reljefa su AWS Terrain Tiles (`exaggeration 1,2`); zgrade su OSM zgrade iz OpenFreeMap pločica, iscrtane iz GeoJSON izvora kojem se u pregledaču dodaje indikativni potencijal (SPEC §12.2: odstupanje duže stranice obrisa od juga → 1.402 … 1.116 kWh/kWp) i boja; zgrade sa podrazumijevanom visinom su bljeđe. U aplikaciji isto dolazi iz `buildings.pmtiles` (Overture).
Kamera: `pitch 56`, `bearing −18`, `zoom 16,9` (pregled) i `18,5` (izabrana zgrada); `map.setPadding` ostavlja mjesto panelu (desktop 440 px desno, chat 400 px, telefon 396 px dolje).

| Događaj | Animacija |
|---|---|
| Pretraga adrese ili izbor iz chata | `map.flyTo({ center, zoom: 17.5, pitch: 55, bearing: -20, duration: 1600, essential: false })` |
| Klik na zgradu | obris na tlu `line-width 0 → 2` (200 ms); zgrada prelazi u `sun-400` (`fill-extrusion-color-transition: { duration: 250 }`); ivica krova i strelica su tanke ekstruzije sa `fill-extrusion-base = visina zgrade`, pa lebde u visini krova (vidi `prototypes/map.html`) |
| Strelica strane krova | ručka (bijeli disk sa tamnim prstenom) na vrhu strelice; prati pokazivač bez kašnjenja; tastaturom korak 5° (Shift 15°) sa prelazom 150 ms; etiketa mijenja tekst bez animacije |
| Panel krova (desktop) | `x 24 → 0`, `opacity 0 → 1`, 250 ms `--ease-out`; mapa dobija `padding.right = 440` kroz `easeTo` (250 ms) |
| Panel krova (telefon) | donji panel: `y 100 % → 0`, opruga `stiffness 380, damping 36`; povlačenje nadolje zatvara |
| Crtanje poligona | novo tjeme `scale 0 → 1` (120 ms); ivica do pokazivača isprekidana, bez animacije; zatvaranje oblika: ispuna `opacity 0 → 0,24` (200 ms) |
| Zgrada nije nađena | tačka klika: prsten `scale 0,6 → 1,6`, `opacity 0,5 → 0`, jednom, 600 ms; kartica kao panel krova |
| Savjet „Klikni na zgradu…" | ulazi 400 ms poslije učitavanja pločica; nestaje na prvi klik |

### 3.2 Chat u bočnom panelu

- Desktop: panel 400 px klizi zdesna (`x 100 % → 0`, 300 ms `--ease-out`); kontrole mape se pomjeraju ulijevo istim trajanjem.
- Telefon: donji panel do 76 % visine; vrh mape ostaje vidljiv sa istaknutom zgradom.
- Kad chat pomjeri mapu, zgrada dobija etiketu „istaknuto iz razgovora" (`opacity` + `y 4 → 0`, 200 ms), koja nestaje poslije 4 s.
- Traka napretka (6 koraka): segment se puni `scaleX 0 → 1`, 300 ms.

### 3.3 Detalji krova i Procjena

| Element | Animacija |
|---|---|
| Kartice izbora (tip krova, nagib) | okvir i pozadina 150 ms; kvačica `scale 0,6 → 1` (150 ms) |
| Klizač nagiba | ručka prati prst; vrijednost se mijenja bez brojača |
| Prelaz Detalji → Procjena | skelet pulsira (`opacity 1 ↔ 0,55`, 1,2 s); lista koraka računa označava se redom kako stižu odgovori |
| Preporučena snaga | brojač 0 → vrijednost, 800 ms `--ease-out`, jednom |
| Vrijednost bez broja („čeka potvrdu tarife", „—") | bez brojača; pločica ulazi kao ostale |
| Stat pločice | ulaze redom (`opacity`, `y 12 → 0`, razmak 60 ms); broj u pločici brojač 600 ms |
| Mjesečni grafikon | stubići `scaleY 0 → 1` odozdo, 500 ms, razmak 25 ms |
| Pravila | redovi ulaze sa razmakom 50 ms; aktivirana prva |
| `SourceBadge` popover | `opacity 0 → 1`, `scale 0,98 → 1`, 150 ms; otvara se na klik i fokus + Enter; Esc zatvara |

Brojači: krajnja vrijednost je odmah u DOM-u za čitače ekrana (vizuelno skriven tekst), a animirani prikaz ima `aria-hidden`.

### 3.4 Moj krov i unos proizvodnje

| Element | Animacija |
|---|---|
| Satna prognoza | stubići `scaleY 0 → 1`, 400 ms; pojas najboljih sati `opacity 0 → 1` 200 ms poslije stubića; linija „sada" bez animacije |
| Danas / Sjutra | sadržaj grafikona `opacity` prelaz 150 ms; segment klizi pozadinom (`layoutId`) |
| Dnevni grafikon | `pathLength 0 → 1`, 700 ms: očekivano, pa izmjereno (+120 ms), pa stvarno (+240 ms) |
| Nema unosa (podrazumijevano stanje) | linija „stvarno" se ne crta; poziv „Unesi proizvodnju" ulazi poslije grafikona (`opacity`, `y 8 → 0`, 250 ms) |
| Faktor k | dok nema 14 dana unosa: „k = —" i traka „uneseno N od 14 dana" (`scaleX`, 300 ms pri promjeni N); kad faktor postoji: brojač 1,00 → vrijednost, 600 ms (vidi okvir `Moj krov · VARIJANTA sa unosima i kalibracijom (PRIMJER) · 1440`) |
| Čip osvježavanja | pri novom upisu tačka jednom pulsira (`scale 1 → 1,6 → 1`, 400 ms) |
| CSV pregled | redovi ulaze sa razmakom 20 ms (najviše 10 redova, ostali odmah) |
| Poruka uspjeha / greške | `opacity`, `y −8 → 0`, 250 ms |

### 3.5 Dokumentacija (CEDIS)

- Koraci čarobnjaka: linija između koraka `scaleX 0 → 1` (300 ms); sadržaj koraka `opacity` + `x 16 → 0` (250 ms) unaprijed, `x −16 → 0` unazad.
- „Napravi PDF-ove": dugme prelazi u stanje učitavanja; lista dokumenata se označava redom kako `pdf-lib` završi svaki.
- Poruka „Ovi podaci ne idu na server" je statična i uvijek vidljiva iznad forme.

## 4. `prefers-reduced-motion`

Provjera: `useReducedMotion()` iz `motion` i `matchMedia("(prefers-reduced-motion: reduce)")` za MapLibre.

| Dio | Ponašanje |
|---|---|
| Landing | priča se ne kači: 7 običnih sekcija jedna ispod druge, svaka sa statičnim kadrom scene (jedan render po poglavlju, `frameloop="never"`) ili slikom |
| Kamera, sunce, paneli | bez kretanja; svako poglavlje prikazuje krajnje stanje |
| Poglavlje 3 | kontrole rade; promjena strane je trenutna, procenat se mijenja bez brojača |
| Grafikoni i brojači | krajnje stanje odmah |
| Mapa | `jumpTo` umjesto `flyTo`; paneli samo `opacity` 150 ms |
| Chat | bez tri tačke; poruke se pojavljuju odmah |
| Skelet | bez pulsiranja (statična siva) |

## 5. Telefon (390 px)

- Zakačeni dio ima visinu `100lvh` (platno se ne mijenja kad se trake pretraživača sklope); tekst, brojač i chat su u sloju visine `100dvh`, pa nema praznog pojasa ispod brojača ni teksta ispod traka. Ukupna visina priče `700svh`.
- Kadar: kuća u gornjih 55 % ekrana (`camera.setViewOffset`, pomak `h/6`), ugao `fov` 54° (58° u pogl. 3 da se kuća koja se okreće vidi cijela, pretapanje kao svjetla); scena ide do dna ekrana, a blok teksta nosi svoj preliv `ink-950` od providnog iznad prvog reda do gotovo punog ispod njega, uz blagi opšti preliv odozdo. Vidi okvire `Landing N · … · 390`.
- `dpr` počinje od pikselne gustine ekrana, najviše 2 (iPhone 3× → 2), MSAA uključen; mapa sjenki 1024, bez praćenja miša. Teksture 512 px sa anizotropnim filtriranjem (do 8×).
- Dugme za chat: tamni stakleni krug 48 px (`ink-900/75`, ivica `white/20`, ikona `sun-400`); bijela pilula ostaje od `lg` naviše.
- Poglavlje 3: kuća se okreće prstom, samo horizontalno; segmenti rade i dodirom.
- Poglavlje 4: dodir na panel umjesto hovera; tooltip se zatvara dodirom van njega.
- Poglavlje 7: dugmad su iznad plutajućeg dugmeta za chat.
- Mete dodira najmanje 44 × 44 px.

## 6. Bez WebGL-a ili na slabom uređaju

1. Prije učitavanja 3D dijela: probno pravljenje `webgl2`/`webgl` konteksta. Ako ne uspije → statični režim.
2. Slab uređaj (`navigator.hardwareConcurrency <= 4` i `deviceMemory <= 4`, ili `saveData`) → statični režim.
3. Tokom rada: mjerač stvarnog broja kadrova (`PerformanceGuard`) u prozorima od 0,5 s uzastopnih kadrova; prozor je spor ispod 75 % najboljeg viđenog fps-a (osvježavanje ekrana: 30, 60 ili 120 Hz), ali nikad iznad 45 fps. Tri spora prozora zaredom (1,5 s) → stepen niže (`lib/quality.ts`): `dpr` 2 → 1,75 → 1,5 → 1,25 → 1 na telefonu (2 → 1,5 → 1 na desktopu) sa sjenkama, zatim bez sjenki; statični režim tek kad i najniži stepen padne ispod 20 fps. Telefon u režimu štednje (30 Hz) zato ne gubi oštrinu. Šejderi i teksture cijele scene (i onoga što se pojavljuje tek u kasnijim poglavljima) pripremaju se u prvom slobodnom trenutku nakon učitavanja, da se ne kompajliraju usred skrola.

Statični režim (slike kao u `prototypes/shots/`): isti DOM, a umjesto platna slika po poglavlju (`<picture>`, AVIF/WebP, do 120 KB po slici, telefon 780 × 1688 (2×), `loading="lazy"` osim prve). Slike se renderuju iz naše scene skriptom u build-u. Poglavlje 3 i dalje mijenja procenat i trake; kuća na slici se ne okreće (po jedna slika za svaku od četiri strane, ako budžet dozvoli).

## 7. Budžet performansi

| Stavka | Cilj |
|---|---|
| LCP landinga | < 2,5 s; LCP element je naslov u DOM-u, ne platno |
| JS za prvi prikaz landinga (bez 3D-a) | ≤ 170 KB gzip |
| 3D dio (`three`, R3F, korišćeni dio drei) | lijeno, ≤ 250 KB gzip, poslije prvog prikaza (`requestIdleCallback` ili prvi skrol) |
| Sličice u sekundi | 60 na desktopu, najmanje 30 na telefonu srednje klase |
| Pozivi crtanja | ≤ 60 |
| Trouglovi | ≤ 80.000 u sceni kuće; reljef Crne Gore 1.024 × 1.024 (≈ 2,1 mil.; telefon 512 × 512 ≈ 524.000) je posebno platno bez svjetala, crta se samo na promjenu skrola i učitava se tek pred poglavlje 7 (radnik + reljef u trakama, §2.4) |
| Svjetla | 1 usmjereno sa sjenkom + 1 hemisferno + mapa okruženja (HDRI 1k, samo za osvjetljenje, ne kao pozadina) |
| Teksture | do 1024 × 1024, KTX2 (Basis); telefon 512 × 512; ukupno 3D resursa (modeli, teksture, HDRI) ≤ 1,5 MB, lijeno. Izuzetak (11.12.2026, budžet privremeno ukinut za pogl. 7): reljef 8.192 px WebP 5,0 MB + visine 3,6 MB (telefon 1,6 + 1,0 MB); optimizacija kasnije |
| Obrada slike | sjaj i vinjeta na desktopu; na telefonu samo vinjeta (DOM); bez dubinske oštrine na telefonu. Sjajevi (sunce, zora, prozori) su teksture izračunate po tekselu, ne gradijenti platna (Safari ih ditheruje u šum u boji) |
| CLS | 0 (platno ima fiksnu veličinu, fontovi sa `font-display: swap` i rezervnim metrikama) |
| Renderovanje | `frameloop="demand"`; pauza kad je kartica skrivena ili platno van ekrana |
| Mapa | let do zgrade ne duže od 1,6 s; paneli ne blokiraju interakciju sa mapom |

Fontovi: Bricolage Grotesque (600, 700), IBM Plex Sans (400, 500, 600), IBM Plex Mono (400, 500, 600); podskupovi `latin` i `latin-ext`, `preload` samo za naslovni rez.

## 8. Pristupačnost

- Svako poglavlje je `<section>` sa `<h2>` (prvo sa `<h1>`); redoslijed fokusa prati redoslijed poglavlja.
- Kad fokus tastaturom uđe u poglavlje koje nije na ekranu, stranica skroluje na njegov opseg.
- Kontrola u poglavlju 3 je radio grupa sa oznakom „Strana krova"; procenat ima `aria-live="polite"`.
- Platno ima `aria-hidden="true"`; sve što scena „kaže" piše i u tekstu.
- Kontrast teksta preko scene obezbjeđuje preliv `ink-950` (najmanje 4,5 : 1 za tekst, 3 : 1 za velike naslove).

## 9. Jezik i podaci

- Landing je pisan običnim riječima: „strana krova", „koliko struje", „višak ide u mrežu i računa ti se". Na landingu nema „kWp": piše se „sistem od 3,9 kW" ili „veličina sistema". „kWh" smije kao jedinica (poznata sa računa za struju), ali uz obične riječi: „koliko struje dnevno, kWh". Stručni pojam u aplikaciji stoji samo uz kratko objašnjenje ispod.
- Landing 1–6: slika scene je filmski kadar (ciljni izgled, §2.0); tekst, kontrole, grafikoni i brojevi preko nje su ono što sajt prikazuje. Mapa je snimak MapLibre prototipa sa OSM zgradama oko Aerodromske. Crna Gora (Landing 7) je render stvarnog terena sa OSM granicom i naseljima.
- Brojevi u dizajnu su stvarni podaci za krov na parceli 2090/144, K.O. Podgorica III (`data/real-data.json`). Gdje podatka nema, prikazano je stanje („nepotvrđeno", „čeka potvrdu tarife", „nema unosa"), ne broj.
- Jedini izmišljeni podaci su u okviru `Moj krov · VARIJANTA sa unosima i kalibracijom (PRIMJER) · 1440` i u pregledu CSV fajla na ekranu `Unos proizvodnje` (oba označena).

## 10. Okviri u `voltis.pen`

| Grupa | Okviri |
|---|---|
| Dizajn sistem | `DS · Tokeni`, `DS · Komponente` |
| Landing desktop | `Landing 1 · Zora · 1440` … `Landing 7 · Crna Gora iz vazduha + podnožje · 1440`; sloj scene u svakom se zove `Scena · filmski kadar …` |
| Landing 7 · rad | `Landing 7 · izvor i provjera konture` — stvarni prikaz, izvor za obradu, maska granice, filmski kadar, provjera konture, zahtjevi za `Generate` koji čekaju |
| Arhiva | `Arhiva · krug 4` — pravci A, B i C (ne primjenjuju se) |
| Landing telefon | `Landing 1 · Zora · 390` … `Landing 7 · Crna Gora iz vazduha · 390` |
| Mapa | `Mapa · ništa izabrano`, `Mapa · izabrana zgrada`, `Mapa · crtanje poligona`, `Mapa · chat otvoren` (svaki `· 1440` i `· 390`) |
| Tok procjene | `Detalji krova`, `Procjena`, `Prijava · unos emaila`, `Prijava · provjeri email` |
| Praćenje | `Moj krov` (stanje „nema unosa"), `Moj krov · VARIJANTA sa unosima i kalibracijom (PRIMJER) · 1440`, `Unos proizvodnje` |
| Papiri i izvori | `Dokumentacija (CEDIS)`, `Izvori` |
| Stanja | `Stanje · učitavanje procjene`, `Stanje · prazno · nema sačuvanog krova`, `Stanje · izvor nedostupan`, `Stanje · zgrada nije nađena` |

| Prototipi | `Prototipi · uživo (browser čvorovi)` — tri žive stranice iz `prototypes/` (treba lokalni server na portu 8765) |

Fajlovi uz dizajn:
- `prototypes/landing-scene.html`, `prototypes/map.html`, `prototypes/montenegro.html` — prototipi (three.js i MapLibre sa CDN-a; nijesu kod aplikacije) i `prototypes/shots/` — snimci (mapa; raniji snimci scene; `montenegro-film/` sa izvorima, maskama i provjerom konture). `prototypes/krug4-scene.html` i `prototypes/shots/krug4/` su arhiva.
- `generated.png`, `generated-1.png` … `generated-6.png` — izvorni filmski kadrovi (JPEG podaci pod nastavkom `.png`, zato ih platno ne prikazuje direktno); `kadrovi/` — isti kadrovi pripremljeni za okvire (1440 i 390) i kadar 7. `generated-4.png` (izmišljen reljef) se ne koristi.
- `scripts/kadar.html` — priprema kadra (isijecanje, pretapanje tvrde ivice, verzija za telefon); `scripts/provjera-konture.html` — poređenje kadra Crne Gore sa maskom OSM granice.
- `ASSETS.md` — spisak resursa trećih strana (samo CC0) sa izvorom i licencom.
- `data/real-data.json`, `data/montenegro-border.geojson`, `data/settlements.geojson` — stvarni podaci.
- `logo/voltis-logo.svg`, `logo/voltis-logo-na-tamnoj.svg`, `logo/voltis-znak.svg`, `logo/voltis-ikona-aplikacije.svg`.
- `scripts/chart.js` — crta grafikone u dizajnu iz stvarnih podataka; u aplikaciji su grafikoni Recharts.
