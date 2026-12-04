# Voltis – specifikacija za implementaciju

> Ovaj fajl je dogovor tima (Petar Simonović 24/076, Ana Vukićević 24/136) o tome šta Voltis radi i kako se pravi. Namijenjen je agentu koji implementira aplikaciju.
> Ako nešto ovdje nije navedeno ili je označeno kao **OTVORENO**, ne izmišljaj: ostavi jasan `TODO` i pitaj tim.
> U repozitorijumu ovaj fajl stavi u `docs/SPEC.md`. Korisnički `README.md` repoa (pokretanje, arhitektura, izvori) napiši posebno.

---

## 0. Pravila koja se ne krše

1. **Nov projekat od nule.** Iz hackathon prototipa (`github.com/stefanzindovic/voltis`) ne preuzima se nikakav kod, struktura, tekst ni dizajn. Preuzeta je samo ideja. Pravilo predmeta: projekat korišćen na drugom predmetu, takmičenju ili konkursu dobija 0 poena.
2. **Bez Google servisa.** Bez Google Maps, Solar API-ja, 3D Tiles i Geocoding-a. Koriste se samo javni, otvoreni izvori.
3. **Nema izmišljenih vrijednosti.** Ako izvor ne odgovori, prikazuje se posljednji sačuvani podatak sa datumom ili jasna poruka. Nikad rezervni „izmišljeni" broj.
4. **Nema konstanti u kodu.** Svaka tarifa, cijena, faktor i gubitak živi u tabeli `parameters`, sa izvorom (URL) i datumom važenja. Vrijednost koju tim još nije potvrdio ide sa `needs_source = true` i vidljivom oznakom u UI-ju.
5. **Jezik interfejsa:** crnogorski, latinica, ijekavica („sjutra", „mjesec", „cijena"). Kod, tabele, rute i komentari su na engleskom.
6. **Rok:** petak 11.12.2026. u 23:59. Predaje se GitHub repo i aplikacija na javnom domenu sa HTTPS-om. Linkovi moraju raditi, inače 0 poena.
7. **Posao koji svakog sata skuplja podatke mora raditi na serveru najkasnije 5.12.** Na odbrani grafikon po danima vrijedi samo ako ima bar 6 dana istorije.

---

## 1. Šta je Voltis

Voltis je veb-aplikacija koja za **konkretan krov u Crnoj Gori** procjenjuje:
- koliko struje bi solarni sistem proizveo;
- koliko bi to uštedjelo po crnogorskim tarifama i pravilima za kupce-proizvođače;
- za koliko se investicija vraća.

Kad vlasnik postavi panele, Voltis **svaki dan** prati tri broja: očekivano (prognoza), izmjereno (satelit) i stvarno (unos korisnika).

Ako je objekat u Crnoj Gori i sistem do 16 kW, Voltis **automatski pripremi dokumentaciju** za CEDIS postupak priključenja kupca-proizvođača.

Korisnik do procjene dolazi na dva načina, koji vode do istog rezultata:
- **3D mapa:** klikne svoju zgradu;
- **chatbot:** vođen razgovor u kojem napiše adresu i odgovara na pitanja.

Zahtjevi profesorke koje projekat mora ispuniti:
- **Hiperlokalno:** rezultat zavisi od orijentacije, nagiba i površine baš tog krova, od sjenke terena i susjednih zgrada, i od stvarne proizvodnje te kuće. Ne zavisi od podataka za cijeli grad.
- **Realno vrijeme:** posao svakog sata upisuje prognozu i satelitsko mjerenje za svaki sačuvani krov, pa se brojke mijenjaju iz dana u dan.
- **Zelena agenda:** dekarbonizacija (obnovljivi izvori, kupci-proizvođači).

Korisnici:

| Korisnik | Šta želi | Šta dobija |
|---|---|---|
| Vlasnik kuće bez solara | da zna isplati li se i koliki sistem | procjenu za svoj krov, preporuku snage, rok povrata, papire za CEDIS |
| Vlasnik kuće sa solarima | da zna radi li sistem kako treba | dnevno poređenje očekivano / izmjereno / stvarno, kalibraciju |
| Stanar u stambenoj zgradi | da zna može li zgrada kao zajednički prozjumer | procjenu za krov zgrade i objašnjenje zajedničkog djelovanja |

---

## 2. Obim i prioriteti

**P0** mora raditi do roka. **P1** je glavni cilj tima i radi se odmah poslije P0. **P2** se radi samo ako ostane vremena.

| ID | Zahtjev | Prioritet |
|---|---|---|
| FR-1 | Pretraga adrese ili pomjeranje 3D mape; klik na zgradu učita obris iz baze (Overture) | P0 |
| FR-2 | Ako zgrada nije ucrtana, korisnik sam nacrta poligon krova | P0 |
| FR-3 | Površina i orijentacija (azimut) iz poligona; korisnik bira tip krova (ravan, jednovodni, dvovodni), potvrđuje ili okreće strelicu azimuta i bira nagib od ponuđenih | P0 |
| FR-4 | Godišnja i mjesečna proizvodnja preko PVGIS-a, sa horizontom terena za tu tačku | P0 |
| FR-5 | Unos potrošnje (kWh ili iznos računa), priključne snage, mono/trofazni priključak, popust na struju da/ne | P0 |
| FR-6 | Ekspertni sistem preporuči snagu (kWp) i prikaže koja su pravila aktivirana | P0 |
| FR-7 | Investicija, godišnja ušteda po tarifama i neto mjerenju, rok povrata, ušteda CO₂ | P0 |
| FR-8 | Čuvanje krova (prijava magic linkom na email) i povratak kasnije | P0 |
| FR-9 | Satna prognoza proizvodnje za danas i sjutra, sa najboljim satima za potrošnju | P0 |
| FR-10 | Posao svakog sata upisuje prognozu i satelitsko mjerenje za svaki sačuvani krov | P0 |
| FR-11 | Grafikon po danima: očekivano naspram izmjerenog | P0 |
| FR-12 | Unos stvarne dnevne proizvodnje ručno ili CSV-om; prikaz na istom grafikonu | P0 |
| FR-13 | Kalibracioni faktor po kući i korigovana procjena | P0 |
| FR-14 | Svaki broj u UI-ju ima vidljiv izvor i datum (ikonica sa popoverom) | P0 |
| MAP-1 | Stilizovana 3D mapa: 3D zgrade iz Overture, 3D teren, bez satelitskog snimka (sekcija 12.2) | P0 |
| FR-17 | Horizont od susjednih zgrada (visine iz Overture) kombinovan sa terenom | P1 |
| FR-20 | Paket dokumenata za CEDIS (obrasci 153-DEV-001, 153-DEV-002, Prilog 1), PDF u pregledaču | P1 |
| FR-21 | Lista koraka priključenja sa rokovima i podsjetnicima | P1 |
| FR-22 | Vođeni chatbot koji vodi do iste procjene i paketa | P1 |
| FR-15 | Upozorenje kad je stvarna proizvodnja više dana zaredom znatno ispod izmjerene | P2 |
| FR-16 | Automatsko povezivanje jednog brenda invertera (SolarEdge Monitoring API) | P2 |
| FR-18 | AI asistent koji odgovara iz Zakona o OIE i pravila CEDIS-a, sa citatima | P2 |
| FR-19 | Izvoz izvještaja o isplativosti u PDF | P2 |
| FR-23 | Uvoz EPCG računa iz PDF-a (parsiranje potrošnje); EPCG nema javni API | P2, prijedlog |
| MAP-2 | Prave sjenke zgrada preko deck.gl-a (eksperimentalni `_shadow`) sa klizačem za doba dana | P2 |

**Nije u obimu:**
- tačni 3D modeli krovova i katastarski podaci;
- čitanje pametnih brojila CEDIS-a: nema javnog interfejsa, iako Zakon o energetici (Sl. list CG 28/25) daje kupcu pravo na podatke;
- porudžbine i instalateri;
- sistemi preko 50 kW;
- elektronska predaja papira: CEDIS zahtjev prima na arhivi, korisnik štampa, potpisuje i predaje sam.

---

## 3. Tehnologije

| Sloj | Tehnologija |
|---|---|
| Backend | Laravel 13, PHP 8.3, monolit |
| Frontend | React + TypeScript preko Inertije; MapLibre GL JS; biblioteka za grafikone (npr. Recharts); `pmtiles` za vektorske pločice; `pdf-lib` za PDF u pregledaču |
| Proračun proizvodnje | Python servis **pv-engine**: FastAPI + pvlib, u istom Docker okruženju; Laravel ga zove preko HTTP-a, nikad preko shell-a |
| Baza | PostgreSQL + PostGIS |
| Keš i red | Redis (keš odgovora izvora, Laravel queue) |
| Uvoz zgrada | DuckDB (ekstenzije `spatial`, `httpfs`), tippecanoe za PMTiles |
| Deploy | Docker Compose na VPS-u, javni domen, HTTPS (npr. Caddy sa automatskim sertifikatom) |

---

## 4. Struktura repozitorijuma (prijedlog)

```
voltis/
├─ app/                      # Laravel: Http, Models, Policies, Jobs, Services
│  └─ Services/
│     ├─ Sources/            # PvgisClient, OpenMeteoClient, NominatimClient
│     ├─ Roof/               # RoofGeometry, HorizonBuilder
│     ├─ Rules/              # ExpertSystem (R1–R12), RuleResult
│     ├─ Economics/          # SavingsCalculator, Co2Calculator
│     └─ Documents/          # PackBuilder (samo tehnička polja)
├─ database/migrations, seeders (parameters sa izvorima)
├─ resources/js/             # React + TS (Inertia stranice, komponente, chat, PDF obrasci)
├─ pv-engine/                # FastAPI + pvlib (main.py, model.py, tests/)
├─ scripts/
│  ├─ overture_import.sql    # DuckDB: izvoz zgrada za okvir
│  ├─ load_buildings.sh      # GeoParquet → PostGIS
│  └─ build_pmtiles.sh       # PostGIS/GeoJSON → tippecanoe → buildings.pmtiles
├─ docker/                   # Caddyfile, php, worker, scheduler
├─ docker-compose.yml
├─ docs/SPEC.md              # ovaj fajl
└─ README.md                 # pokretanje, arhitektura, izvori, atribucije
```

Servisi u `docker-compose.yml`:
- `caddy`;
- `app` (php-fpm);
- `worker` (`php artisan queue:work`);
- `scheduler` (`php artisan schedule:work`);
- `db` (`postgis/postgis`);
- `redis`;
- `pv-engine`.

---

## 5. Izvori podataka

Pregledač **nikad** ne zove javne izvore direktno. PVGIS to ne dozvoljava (nema AJAX/CORS), a ovako se sve kešira i poštuju limiti.

| Izvor | Tip | Šta uzimamo | Osvježavanje | Klasa u kodu |
|---|---|---|---|---|
| **Overture Maps, buildings** (OSM + Microsoft i Google ML obrisi; ODbL za OSM dio) | strukturirani, GeoParquet | obris, `height`, `num_floors`, `roof_shape`, `roof_direction`, `class`, izvor | izdanja mjesečno; mi uvozimo jednom (i po potrebi ponovo) | `scripts/overture_import.sql`, `BuildingRepository::at(lat, lng)` |
| **PVGIS 5.3** (EU JRC) | strukturirani, JSON | godišnja i mjesečna proizvodnja za nagib/azimut/snagu; profil horizonta; optimalni uglovi | statičan klimatski prosjek 2005–2023 (SARAH-3, ~5 km); horizont iz SRTM-a | `PvgisClient::pvcalc()`, `PvgisClient::horizon()` |
| **Open-Meteo Forecast** | strukturirani, JSON | GHI, DNI, DHI, temperatura, vjetar po satima | ICON-EU ~7 km i ECMWF 9 km, do 16 dana; mi zovemo svaki sat | `OpenMeteoClient::forecast()` |
| **Open-Meteo Satellite Radiation** | strukturirani, JSON | izmjereno zračenje po satima | DWD/EUMETSAT MTG, 0,025° (~2,5 km), na 10 min, kašnjenje ~20 min, arhiva od februara 2026. | `OpenMeteoClient::satellite()` |
| **AWS Terrain Tiles** (Mapzen; za Evropu EU-DEM) | raster pločice, terrarium | 3D teren i sjenčenje reljefa na mapi | statično | MapLibre `raster-dem` |
| **OpenFreeMap** | vektorske pločice (OSM) | podloga: ulice, nazivi | statično | MapLibre stil |
| **Nominatim** (OSM) | JSON | geokodiranje adrese → koordinate | po upitu | `NominatimClient::search()` (server, keš, ≤ 1 zahtjev/s, User-Agent, bez autocomplete-a) |
| **REGAGEN odluke, EPCG cjenovnik** | nestrukturirani, PDF → tabela | cijena energije VT/NT, mrežarina, gubici, naknada za OIE, popusti | godišnje; mrežarina se mijenja 1.1.2027. | ručno u `parameters`; `TariffRepository::current()` |
| **Zakon o OIE** (Sl. list CG 82/24), **CEDIS Procedura 153-DEV** (25.09.2025), **Zakon o izgradnji objekata** (114/26, čl. 61, 74a), **Pravilnik o zajedničkom djelovanju** (3.6.2026) | nestrukturirani, PDF | pravila za ekspertni sistem i paket dokumenata | kad se propis promijeni | pravila u kodu sa referencom na član |
| **Unos korisnika** | strukturirani | potrošnja, priključna snaga, faze, nagib, stvarna proizvodnja (ručno/CSV) | kad korisnik unese | forme, `ProductionImport::fromCsv()` |

### 5.1 Konvencije koje se lako pobrkaju (obavezno testirati)

- **Azimut u bazi** čuvamo u PVGIS konvenciji („aspect"): 0° = jug, −90° = istok, 90° = zapad, ±180° = sjever.
  - pvlib koristi kompas (0° = sjever, 90° = istok, 180° = jug): `pvlib_az = (aspect + 180) mod 360`.
  - Open-Meteo GTI koristi istu konvenciju kao PVGIS.
- **Nagib** 0° je horizontalno.
- **Horizont** čuvamo kao niz od 36 vrijednosti (svakih 10°), počev od sjevera, u smjeru kazaljke. Tako ga očekuje i PVGIS `userhorizon`.
- **Open-Meteo zračenje** je prosjek *prethodnog* sata. Položaj sunca računaj za sredinu tog sata (ts − 30 min).
- **Vjetar:** traži `wind_speed_unit=ms`, jer Faiman model očekuje m/s.
- **Vrijeme:** sve se čuva u UTC; dnevni zbirovi po lokalnom danu `Europe/Podgorica`.
- **Satelitski GTI** iz Open-Meteo pretpostavlja albedo 20% i izotropno nebo. Mi isto koristimo izotropni model i albedo 0,2, da očekivano i izmjereno budu uporedivi.

### 5.2 Primjeri poziva

PVGIS (samo sa servera; limit 30 poziva/s; keš po `(lat, lng, tilt, aspect, kwp, horizon_hash)`):

```
GET https://re.jrc.ec.europa.eu/api/v5_3/PVcalc
    ?lat=42.4411&lon=19.2636&peakpower=1&loss=14
    &angle=30&aspect=0&outputformat=json
    &userhorizon=<36 vrijednosti, od sjevera u smjeru kazaljke>
GET https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?...&optimalangles=1   # predlog nagiba za ravan krov
GET https://re.jrc.ec.europa.eu/api/v5_3/printhorizon?lat=..&lon=..&outputformat=json
```

Open-Meteo Forecast (jedan poziv za sve ćelije mreže, više koordinata odjednom):

```
GET https://api.open-meteo.com/v1/forecast
    ?latitude=42.4375,42.4625&longitude=19.2625,19.2875
    &hourly=shortwave_radiation,direct_normal_irradiance,diffuse_radiation,temperature_2m,wind_speed_10m
    &past_days=1&forecast_days=2&timezone=GMT&wind_speed_unit=ms
```

Open-Meteo Satellite: `https://satellite-api.open-meteo.com/v1/archive`, model `satellite_radiation_seamless`, iste komponente zračenja za posljednja 24 h, po ćeliji. Tačne nazive parametara provjeri u zvaničnoj dokumentaciji prije implementacije.

**Limit:** Open-Meteo do 10.000 poziva dnevno za nekomercijalnu upotrebu. Zato se zračenje povlači **po ćeliji mreže od 0,025°**, a ne po krovu: broj poziva ne raste sa brojem krovova.

### 5.3 Uvoz zgrada (jednom)

DuckDB čita Overture `theme=buildings/type=building` samo za okvir i snima GeoParquet. MVP je okvir Podgorice. Ako veličina dozvoljava, uvezi cijelu Crnu Goru (okvir je u `.env`).

```sql
-- scripts/overture_import.sql (skica; šemu i aktuelno izdanje provjeri na docs.overturemaps.org)
INSTALL spatial; LOAD spatial; INSTALL httpfs; LOAD httpfs;
SET s3_region = 'us-west-2';
COPY (
  SELECT id, class, height, num_floors, roof_shape, roof_direction,
         sources[1].dataset AS source, geometry
  FROM read_parquet('s3://overturemaps-us-west-2/release/<IZDANJE>/theme=buildings/type=building/*',
                    hive_partitioning = 1)
  WHERE bbox.xmin BETWEEN :xmin AND :xmax AND bbox.ymin BETWEEN :ymin AND :ymax
) TO 'buildings.parquet' (FORMAT PARQUET);
```

Zatim:
1. Uvezi u PostGIS tabelu `buildings` (sekcija 9).
2. **Odmah ispiši statistiku:** ukupno zgrada, koliko ih ima `height`, koliko `num_floors`, `roof_shape`, `roof_direction`, i iz kog su izvora (OSM ili ML). Ide u izvještaj.
3. Napravi `buildings.pmtiles` (tippecanoe) sa svojstvima `id`, `render_height`, `height_known` (bool) i `potential` (sekcija 12.2), i serviraj ga statički sa istog domena (HTTP range).

---

## 6. Metodologija

### 6.1 Krov iz poligona
1. Poligon (Overture ili nacrtan) projektuj u UTM 34N (EPSG:32634) i izračunaj površinu.
2. **Kosi krov:** sljeme je `roof_direction` ako postoji. Inače je to pravac duže stranice `ST_OrientedEnvelope`. Vode gledaju okomito na sljeme. Bira se voda bliža jugu i njen azimut ide u proračun.
3. **Ravan krov:** paneli na nosačima, podrazumijevano jug. Nagib predloži PVGIS `optimalangles=1`, a korisnik može promijeniti.
4. **Nagib** korisnik bira od ponuđenih (npr. 10°, 20°, 30°, 40°, sa sličicom). Podrazumijevano je 30° za kosi krov.
5. **Iskoristiva površina** = površina × `usable_factor`.
6. **Maksimalna snaga krova** = iskoristiva površina × `panel_wp_per_m2`. Oba broja su parametri sa izvorom; korisnik ih vidi i može promijeniti.
7. Korisnik uvijek vidi strelicu azimuta na mapi i može je okrenuti. Geometrija iz obrisa je naša metoda, ne preuzeta, i tako se i predstavlja.

Zašto je azimut važniji od nagiba (PVGIS 5.3, centar Podgorice, 1 kWp, gubici 14%, provjereno 26.11.2026):

| Krov | kWh/kWp godišnje | Naspram optimuma |
|---|---|---|
| optimalno (37°, azimut −2°) | 1.411 | – |
| jug 30° | 1.402 | −1% |
| jug 20° | 1.361 | −4% |
| horizontalno 0° | 1.185 | −16% |
| jugoistok / jugozapad 30° | 1.325 / 1.314 | −6% / −7% |
| istok / zapad 30° | 1.123 / 1.109 | −20% / −21% |
| sjever 30° | 767 | −46% |

### 6.2 Horizont (sjenke)
- **Teren:** PVGIS `printhorizon` za tačku.
- **Zgrade (FR-17, P1):**
  - posmatraju se susjedi u krugu od 150 m;
  - za svaki od 36 pravaca: ugao = `atan((visina_susjeda − visina_krova) / udaljenost)`, a uzima se najveći;
  - visina susjeda je `height`, inače `num_floors × 3 m`, inače parametar `assumed_building_height` (označen kao pretpostavka).
- **Kombinovani horizont** = veći od dva ugla po pravcu. Čuva se uz krov (`horizon_json`).

### 6.3 Dugoročna procjena
PVGIS `PVcalc` sa nagibom, azimutom, snagom, gubicima 14% i `userhorizon` = kombinovani horizont. Rezultat:
- godišnja proizvodnja `E_y`;
- 12 mjesečnih vrijednosti (trebaju i za CEDIS obrazac 001);
- specifična proizvodnja (kWh/kWp).

### 6.4 Proizvodnja po satima (pv-engine)
Isti model za prognozu i za satelit:

1. Položaj sunca: `pvlib.solarposition.get_solarposition` za sredinu sata.
2. Ako je visina sunca ispod horizonta krova za taj azimut, `DNI = 0`.
3. Zračenje na nagnutu površinu: `pvlib.irradiance.get_total_irradiance(..., model="isotropic", albedo=0.2)`, rezultat je `G_poa`.
4. Temperatura ćelije (Faiman): `T_cell = T_air + G_poa / (u0 + u1·v)`, uz `u0 = 25,0` i `u1 = 6,84` (podrazumijevano u pvlib-u).
5. Snaga (PVWatts): `P_dc = G_poa/1000 · P_dc0 · [1 + γ·(T_cell − 25)]`. γ je iz deklaracije panela (parametar; pvlib navodi tipično −0,002 do −0,005 po °C).
6. Gubici sistema 14% (kao PVGIS): `P = P_dc · (1 − 0,14)`, pa kWh za taj sat.

Endpointi:
- `POST /simulate`
  - ulaz: krovovi (id, lat, lon, tilt, aspect, kwp, gamma, horizon[36]) i vremenska serija (ts, GHI, DNI, DHI, temp, wind);
  - izlaz: kWh po satu po krovu.
- `POST /validate`
  - ulaz: krov i PVGIS tipična godina (TMY);
  - izlaz: godišnja proizvodnja pv-engine-a naspram PVGIS PVcalc, razlika u %.
  - Ako je razlika veća od nekoliko procenata, greška je u našem kodu (azimut, jedinice, vremenska zona). Rezultat ide u izvještaj.

### 6.5 Tri sloja i kalibracija

| Sloj | Oznaka | Izvor | Kada |
|---|---|---|---|
| Očekivano | E_f | Open-Meteo prognoza kroz model 6.4 | unaprijed, osvježava se svaki sat |
| Izmjereno | E_s | Open-Meteo satelit kroz isti model | ~20 min poslije stvarnog vremena |
| Stvarno | E_a | unos korisnika (ručno, CSV) ili inverter (P2) | dnevno |

- Razlika E_f i E_s pokazuje koliko je prognoza pogodila vrijeme. Razlika E_s i E_a pokazuje koliko se taj krov razlikuje od modela (drvo, prljavština, kvar).
- **Kalibracija:** `k = ΣE_a / ΣE_s` za dane sa stvarnim podacima.
  - Prozor: najmanje 14 dana podataka, najviše posljednjih 30.
  - `k` se ograničava na 0,6–1,1.
  - Korigovana prognoza je `k · E_f`.
  - Faktor se računa naspram satelita, ne prognoze, da greška vremena ne uđe u faktor.
- UI pokazuje odstupanje procjene (%) prije i poslije kalibracije (NFR-4).

---

## 7. Ekspertni sistem (FR-6)

Pravila „ako … onda …" sa ulančavanjem unaprijed. Svaka preporuka vraća listu aktiviranih pravila sa kratkim obrazloženjem i osnovom (član zakona ili „naše pravilo"). UI ih prikazuje.

| Pravilo | Ako | Onda | Osnov |
|---|---|---|---|
| R1 | uvijek | ciljna snaga = godišnja potrošnja / specifična proizvodnja krova | neto mjerenje je godišnje; višak se plaća bez mrežarine (naše zaključivanje iz čl. 68) |
| R2 | ciljna > maksimalna snaga krova | snaga = maksimalna snaga krova | geometrija |
| R3 | snaga > priključna snaga objekta | snaga = priključna snaga | Zakon o OIE čl. 62 st. 1 |
| R4 | snaga ≤ 16 kW | neto mjerenje; pojednostavljeni postupak; CEDIS odlučuje u 30 dana | čl. 62, 64, 66, 68 |
| R5 | 16 < snaga ≤ 50 kW | neto obračun: višak × (cijena − 5%) | čl. 69 |
| R6 | azimut izabrane vode > 90° od juga | upozorenje o nepovoljnoj orijentaciji; prikazati i istočnu/zapadnu varijantu | naše pravilo |
| R7 | stambena zgrada sa više stanova | predložiti zajedničkog kupca-proizvođača | čl. 71 |
| R8 | korisnik ima popust na struju | ušteda po cijeni sa popustom | EPCG popusti (38% i 21,5%; potvrditi u `parameters`) |
| R9 | prije pravljenja paketa | snaga ne smije preći priključnu snagu, inače nema paketa | čl. 62 st. 1 |
| R10 | snaga ≤ 16 kW i objekat u CG | ponuditi paket za pojednostavljeni postupak; preko 16 kW objasniti redovni postupak, bez paketa | čl. 62 st. 4; 153-DEV t. 2 |
| R11 | priključak monofazni | upozorenje: granica je „ekvivalentna snaga" za priključak koji nije trofazni, provjeriti sa CEDIS-om | čl. 62 st. 4 |
| R12 | zgrada sa više stanova | objasniti zajedničko djelovanje (ugovor članova, zastupnik); paket se ne pravi automatski | Pravilnik 3.6.2026, čl. 9, 20–22 |

- Preko 50 kW: poruka da je van obima aplikacije.
- „Stambena zgrada sa više stanova" se određuje iz Overture `class` ili `num_floors ≥ 3`, uz potvrdu korisnika.

---

## 8. Isplativost i CO₂ (FR-7)

- **Investicija** = snaga × `price_per_kwp`. Podrazumijevano oko 1.000 €/kWp (izvedeno iz programa Solari 5000+: 70 mil. € za 70 MW); korisnik može upisati svoju ponudu.
- **Godišnja ušteda pod neto mjerenjem:**
  - proizvodnja do visine godišnje potrošnje vrijedi punu cijenu kWh: energija, mrežarina, gubici, naknada za OIE;
  - višak preko potrošnje vrijedi samo cijenu energije, bez mrežarine. Poravnanje je 1. aprila (čl. 63, 68).
- **Viša i niža tarifa:** niža je 23–07 h i nedjeljom cijeli dan. Proizvodnja nedjeljom ide po nižoj, ostala po višoj tarifi. Aproksimacija: 1/7 godišnje proizvodnje po nižoj.
- **Rok povrata** = investicija / godišnja ušteda.
- **CO₂** = godišnja proizvodnja × `emission_factor`. **OTVORENO:** zvanični nacionalni faktor nije objavljen. Aplikacija mora pokazati koji faktor i metodu koristi:
  - IFI harmonizovani 0,83 kg/kWh, ili
  - prosjek mreže 0,26–0,36 kg/kWh.

  Tim bira jedan prije predaje.
- **OTVORENO:** EPCG cijene VT/NT za 2026. i REGAGEN mrežarina. Seed sa `needs_source = true` dok tim ne upiše vrijednosti iz primarnog izvora.

---

## 9. Model podataka

```text
buildings           id (text, Overture GERS id, PK), geom (MultiPolygon, 4326, GiST),
                    class, height, num_floors, roof_shape, roof_direction, source, imported_at

users               id, email (unique), name (nullable), created_at
magic_link_tokens   id, user_id, token_hash, expires_at (15 min), used_at

roofs               id, user_id, building_id (nullable → buildings), geom (Polygon, 4326, GiST),
                    area_m2, roof_type (flat|mono|gable), tilt_deg, aspect_deg, usable_factor,
                    kwp, connection_kw, phases (1|3), building_type, has_discount, horizon_json,
                    grid_cell (text, npr. "42.4375_19.2625"), created_at

assessments         id, roof_id (nullable za nesačuvane), lat, lng, tilt_deg, aspect_deg, kwp,
                    kwh_year, kwh_month (jsonb[12]), specific_yield, horizon_hash,
                    rules_fired (jsonb), economics (jsonb), source_version, fetched_at

hourly_series       roof_id, ts (UTC, sat) – PK (roof_id, ts),
                    ghi_f, dni_f, dhi_f, ghi_s, dni_s, dhi_s, temp_c, wind_ms,
                    kwh_expected, kwh_measured, updated_at

actual_production   roof_id, day (date) – PK (roof_id, day), kwh, source (manual|csv|inverter), created_at
calibrations        roof_id (PK), k, window_days, deviation_before_pct, deviation_after_pct, computed_at

parameters          key, value, unit, valid_from, valid_to, source_url, source_date, needs_source (bool)

document_packs      id, assessment_id, user_id (nullable), step_status (jsonb), dates (jsonb), created_at
                    – BEZ ličnih podataka (bez JMB-a, imena, adrese stanovanja)
```

- Dnevni prikaz se računa iz `hourly_series` (zbir po lokalnom danu `Europe/Podgorica`) i spaja sa `actual_production`. Ako tabela naraste, dnevni zbirovi idu u materijalizovani pogled.
- Korisnik može obrisati nalog i sve krovove (kaskadno).

---

## 10. API

JSON. Endpointi koji čitaju ili mijenjaju tuđe podatke traže prijavu i policy „vlasnik". Resursi se uvijek traže preko vlasnika (`$user->roofs()->findOrFail($id)`), nikad golim ID-em.

| Metod i putanja | Prijava | Šta radi | FR |
|---|---|---|---|
| `GET /api/geocode?q=` | ne | adresa → kandidati (Nominatim, keš, throttle) | FR-1, FR-22 |
| `GET /api/buildings/at?lat=&lng=` | ne | zgrada koja sadrži tačku (`ST_Contains`), GeoJSON + atributi | FR-1 |
| `POST /api/assess` | ne | prima `building_id` ili poligon, tip krova, nagib, azimut (opciono), potrošnju, priključak, popust; vraća površinu, azimut, horizont, PVGIS procjenu (12 mjeseci), preporuku sa aktiviranim pravilima, isplativost, CO₂, izvore | FR-3–7, 14 |
| `GET /api/assessments/{id}/pack` | ne* | tehnička polja za paket dokumenata (bez ličnih podataka) | FR-20 |
| `POST /api/roofs` | da | čuva krov i pokreće prvo povlačenje serija | FR-8 |
| `GET /api/roofs/{id}` | vlasnik | krov, posljednja procjena, faktor k | FR-8 |
| `DELETE /api/roofs/{id}` | vlasnik | briše krov i serije | – |
| `GET /api/roofs/{id}/forecast` | vlasnik | satna prognoza danas i sjutra (korigovana sa k), najbolji sati za potrošnju | FR-9 |
| `GET /api/roofs/{id}/daily?from=&to=` | vlasnik | dnevno: očekivano / izmjereno / stvarno | FR-11, 12 |
| `POST /api/roofs/{id}/production` | vlasnik | unos stvarne proizvodnje: jedan dan ili CSV (`date,kWh`), pregled prije upisa | FR-12 |
| `GET /api/parameters` | ne | aktuelne tarife i parametri sa izvorima | FR-14 |
| `POST /auth/magic-link`, `GET /auth/consume/{token}` | ne | prijava emailom; token se čuva kao hash, važi 15 min, jednom | FR-8 |
| `DELETE /api/account` | da | brisanje naloga i svih podataka | – |

\* Procjena bez prijave ima neprediktivan ID (UUID). Paket sadrži samo tehničke podatke.

**Throttle:** `/api/assess`, `/api/geocode`, `/api/buildings/at`, `/auth/magic-link`.

---

## 11. Pozadinski poslovi

| Posao | Kada | Šta radi |
|---|---|---|
| `FetchHourlySeries` | svaki sat, u minutu 25 (satelit kasni ~20 min) | grupiše sačuvane krovove po ćeliji 0,025°; jedan poziv prognoze za sve ćelije (`past_days=1`, `forecast_days=2`); satelit za posljednja 24 h po ćeliji; poziva pv-engine `/simulate`; upsert u `hourly_series` |
| `RecalibrateRoofs` | dnevno u 03:00 | za krovove sa stvarnim podacima računa k (14–30 dana, ograničeno 0,6–1,1) |
| `RefreshAssessments` | sedmično | obnavlja PVGIS procjene starije od 30 dana |
| `BuildPotentialTiles` | ručno, poslije uvoza zgrada | računa indikativni potencijal po zgradi i pravi `buildings.pmtiles` (sekcija 12.2) |

- Posao bilježi vrijeme posljednjeg uspješnog upisa (NFR-1). UI ga prikazuje.
- Ako izvor ne odgovori, posao ništa ne izmišlja: ponovi pokušaj kasnije, a UI pokazuje posljednji podatak sa datumom.
- Za cijelu Podgoricu to je nekoliko ćelija: oko 24 poziva prognoze i nekoliko desetina poziva satelita dnevno, daleko ispod 10.000.

---

## 12. Frontend

### 12.1 Ekrani i tok
1. **Mapa:** 3D mapa, pretraga adrese, klik na zgradu ili crtanje krova; prikaz obrisa, površine i strelice azimuta. Dugme za chat otvara bočni panel.
2. **Detalji krova:** tip krova, nagib (sa sličicom šta znači koji ugao), potrošnja ili iznos računa, priključna snaga, mono/trofazni, popust da/ne.
3. **Procjena:**
   - godišnja i mjesečna proizvodnja (stubičasti grafikon);
   - preporučena snaga sa listom aktiviranih pravila;
   - investicija, ušteda, rok povrata, CO₂, svaki broj sa ikonicom izvora;
   - dugmad „Sačuvaj i prati" i, za CG do 16 kW, „Pripremi dokumentaciju".
4. **Moj krov (praćenje):**
   - prognoza za danas i sjutra po satima, sa označenim najboljim satima za potrošnju;
   - grafikon po danima: očekivano, izmjereno, stvarno;
   - faktor k i odstupanje prije i poslije kalibracije;
   - vrijeme posljednjeg osvježavanja.
5. **Unos proizvodnje:** jedan dan ručno ili CSV (`date,kWh`), pregled prije upisa.
6. **Dokumentacija:** čarobnjak za paket (sekcija 13).
7. **Izvori:** stranica sa svim parametrima, izvorima, datumima i atribucijama.

Tokovi:
- vlasnik bez solara: 1 → 2 → 3 (gotovo za 1–2 minuta, bez prijave);
- vlasnik sa solarima: 1 → 2 → 3 → prijava → 4 → 5, pa svaki dan 4.

Interfejs je responzivan (telefon i desktop) i na crnogorskom (NFR-9).

### 12.2 3D mapa bez Google-a (MAP-1)
Stilizovana 3D maketa grada, bez satelitskog snimka. Treba da izgleda fino:

| Sloj | Izvor | Kako |
|---|---|---|
| Podloga | OpenFreeMap vektorske pločice | svijetla, smirena MapLibre tema |
| 3D zgrade | `buildings.pmtiles` | `fill-extrusion` po `render_height`: `height`, inače `num_floors × 3 m`, inače pretpostavljena visina u **bljeđoj** boji (`height_known = false`) |
| Boja krova | svojstvo `potential` u pločicama | indikativni potencijal (kWh/kWp) po zgradi; legenda „indikativno, tačan broj poslije klika" |
| Izabrani krov | naš API | istaknut obris i strelica azimuta koju korisnik može okrenuti |
| 3D teren | AWS Terrain Tiles, terrarium | `raster-dem` izvor + `setTerrain` sa blagim `exaggeration` |
| Sjenčenje reljefa | isti DEM | sloj `hillshade` |
| Nebo i magla | MapLibre | sloj/stil `sky` |
| Svjetlo | položaj sunca | `light` postavljen iz pravca sunca za izabrani sat |

- **Indikativni potencijal po zgradi** (bez PVGIS poziva po zgradi):
  - PVGIS specifična proizvodnja za optimum po ćeliji mreže (samo ćelije sa zgradama, keširano);
  - × faktor orijentacije iz azimuta obrisa (lookup tabela iz 6.1, relativno naspram optimuma).
  - Tačan broj se računa tek na klik (`/api/assess`).
- **Atribucije na mapi su obavezne** (sekcija 18).

### 12.3 Vođeni chatbot (FR-22)
- **Mašina stanja** u frontendu, sa dugmićima za brze odgovore. Koristi iste endpointe kao mapa. Tok:
  1. adresa (`/api/geocode`) → izbor zgrade na mapi (`/api/buildings/at`) ili crtanje;
  2. potvrda strane krova (strelica) i tipa krova;
  3. priključak: mono/trofazni, priključna snaga, broj brojila (sa računa);
  4. potrošnja: prosjek računa ili 12 mjeseci;
  5. rezultat (`/api/assess`) sa obrazloženjem pravila;
  6. ponuda paketa dokumenata (ako važe R9 i R10).
- Chat i mapa su sinhronizovani: chat pomjera mapu i ističe zgradu.
- Brojevi i odluke **nikad ne dolaze iz jezičkog modela**. LLM je opcioni sloj samo za razumijevanje slobodnog teksta (izvlačenje adrese ili broja). Isključen je podrazumijevano (`LLM_ENABLED=false`) i aplikacija mora raditi bez njega.
- Stanje razgovora živi u pregledaču, ne na serveru.

---

## 13. Paket dokumenata za CEDIS (FR-20, FR-21)

**Kada:** objekat u Crnoj Gori, snaga ≤ 16 kW, ne prelazi priključnu snagu (R9, R10). Za zgradu sa više stanova se objašnjava zajedničko djelovanje (R12) umjesto paketa.

**Privatnost (obavezno):**
- JMB, ime, ime oca, adresa stanovanja i telefon **ne idu na server**.
- Forma za lične podatke i PDF (`pdf-lib`) se prave u pregledaču. Server vraća samo tehnička polja (`/api/assessments/{id}/pack`).
- Ako korisnik sačuva nacrt, čuva se sve osim JMB-a.
- Rezultat je ZIP sa PDF-ovima i listom koraka.

Obrasci su iz CEDIS-ove **Procedure o pojednostavljenom postupku priključenja kupaca-proizvođača na distributivni sistem**, ID 153-DEV, verzija 1, usvojena 25.09.2025. Raspored polja treba da prati originalni obrazac. U podnožju svakog PDF-a: „Pripremljeno po obrascu 153-DEV v1 (25.09.2025); provjereno <datum>; nije pravni savjet".

### 13.1 Obrazac 153-DEV-001: Zahtjev za izdavanje tehničkih uslova za priključenje elektrane na distributivni sistem
Uvod: „Na osnovu člana 62 Zakona o korišćenju energije iz obnovljivih izvora (Sl. list CG 082/24 od 23.08.2024.)". Broj i datum popunjava CEDIS.

| Polje | Ko popunjava |
|---|---|
| Tip objekta, lokacija (mjesto) | Voltis (iz zgrade/krova) |
| Korišćena primarna energija | Voltis: sunce |
| Instalisana snaga elektrane (kW) | Voltis (preporuka ili izbor korisnika) |
| Broj brojila preko koga se vrši razmjena | korisnik (sa računa) |
| Godišnja proizvodnja i procijenjena proizvodnja po mjesecima 1–12 (kWh) | Voltis (PVGIS `kwh_month`) |
| Planirano vrijeme priključenja na mrežu | korisnik (predlog: +2 mjeseca) |
| Vrsta generatora | Voltis: g) fotogeni sa invertorom |
| Tehnički podaci (broj generatora, Sng kVA, Png kW, Ung kV, Ing A, cos φ, Hz, sertifikat MEST EN 50549-1) | korisnik ili izvođač; Voltis nudi polja i napomenu |
| Pretvarači: upravljanje (vođeno preko mreže / sopstveno) | korisnik ili izvođač |
| Način rada | Voltis: paralelan rad sa mrežom |
| Naponski nivo priključka | Voltis: 0,4 kV |
| Prilozi | ovjerena jednopolna šema (projektant/izvođač), originalan List nepokretnosti ne stariji od 1 mjeseca |
| Podnosilac, fizičko lice: prezime, ime oca i ime, JMB, adresa stanovanja, adresa objekta, kontakt telefon | korisnik, samo u pregledaču |
| Mjesto i datum | korisnik |

### 13.2 Obrazac 153-DEV-002: Obavještenje o ispunjenosti tehničkih uslova i o izgradnji elektrane
Svrha: zaključenje Ugovora o priključenju kupca-proizvođača, i obavještenje potrebno da bi se sa snabdjevačem zaključio ugovor o kupoprodaji.

Polja:
- broj i datum tehničkih uslova (korisnik);
- **I. lice:** ime, ime oca, prezime, JMB, adresa (mjesto, poštanski broj, ulica, broj), e-mail, telefon; pravno lice i punomoćnik su opciono;
- **II. objekat:** lokacija, parcela br., K.O., primarna energija, instalisana snaga (kVA), naponski nivo priključka (kV), adresa;
- **III. broj obračunskog mjernog mjesta;**
- mjesto, datum, potpis.

Obavezni prilozi (štiklirana lista):
- izvod iz registra (pravna lica);
- punomoćje;
- izjava ovlašćenog izvođača da je elektrana izvedena po propisima i tehničkim uslovima CEDIS-a;
- izvještaj (stručni nalaz) ovlašćene organizacije da instalacije ispunjavaju tehničke uslove;
- licenca firme izvođača i odgovornog izvođača;
- prijava građenja komunalnom inspektoru lokalne samouprave;
- atesti proizvođača opreme.

### 13.3 Prilog 1: Izjava izvođača
„(naziv privrednog društva izvođača) IZJAVLJUJEM da je objekat – elektrana" sa poljima:
- naziv, lokacija, katastarska opština i parcela;
- tip objekta, namjena, korišćena primarna energija.

Objekat je „izgrađen u skladu sa tehničkim uslovima za priključenje izdatim od strane CEDIS-a br. ___", zakonom, propisima, standardima i normativima, „da nema skrivenih mana i da je podoban za upotrebu". Slijedi izjava pod krivičnom i materijalnom odgovornošću, mjesto i datum, potpis ovlašćenog lica. Voltis upiše podatke objekta, a izvođač potpisuje.

### 13.4 Propratni dopis za prijavu građenja (opština)
Zakon o izgradnji objekata čl. 74a: fotonaponski sistemi do 999 kW grade se bez građevinske dozvole, na osnovu prijave. Uz prijavu idu elaborat statičke stabilnosti objekta (licencirani inženjer) i dokaz o uslovima priključenja; postupak traje najviše 30 dana; bliža pravila donosi opština.
- Voltis pravi samo dopis sa podacima objekta i spiskom priloga.
- **OTVORENO:** opštinski obrazac za Podgoricu nije nađen, pa dopis nosi oznaku „nacrt".

### 13.5 Lista koraka i rokova (FR-21)

| # | Korak | Rok ili napomena |
|---|---|---|
| 1 | Predaja zahtjeva 001 na arhivi CEDIS-a | dopuna u roku od 3 dana ako fali nešto |
| 2 | CEDIS izdaje tehničke uslove ili odbija | najkasnije 30 dana; cijeli postupak najviše 30 dana |
| 3 | Prijava građenja opštini (komunalna inspekcija) | postupak najviše 30 dana (čl. 74a) |
| 4 | Ugradnja (izvođač) | specifikacija iz procjene: kWp, broj panela, okvirni invertor |
| 5 | Obavještenje 002 + prilozi CEDIS-u | do 100 kW za probni rad dovoljan atest o ispravnosti instalacija (čl. 61 st. 2) |
| 6 | CEDIS pregled, kontrolno brojilo, Ugovor o priključenju kupca-proizvođača | potpis |
| 7 | Ugovor o kupoprodaji sa snabdjevačem | neto mjerenje; godišnje poravnanje 1. aprila |

Podsjetnici su opcioni: email za prijavljene korisnike, sa datumima iz `document_packs`.

**OTVORENO (ne izmišljati):**
- saglasnost etažnih vlasnika za zajednički krov;
- obrazac ugovora snabdjevača za kupca-proizvođača;
- uslovi EPCG Solari za 2026. Ko ide preko EPCG Solar gradnje, njihova firma vodi papire, pa Voltis tu daje samo procjenu i link.

---

## 14. Sigurnost i privatnost

- **Nema shell poziva sa korisničkim podacima.** ID-evi se validiraju (format), a putanje se grade samo od internih ID-eva.
- **Nema admin ekrana sa tuđim podacima.** Svaki pristup krovu prolazi kroz policy „vlasnik".
- **Nema IDOR-a:** resursi se traže preko vlasnika, nikad golim ID-em. Feature testovi to pokrivaju.
- **Magic link:** token se čuva kao hash, važi 15 minuta, jednokratan. Throttle po emailu i IP-u.
- **Lični podaci na serveru:** samo email, lokacija krova i proizvodnja. Ime i telefon se ne traže; JMB nikad ne ide na server.
- **API ključ invertera** (P2): Laravel `encrypted` cast; nikad se ne vraća frontendu.
- **Ostalo:**
  - HTTPS svuda;
  - `.env` van repoa i `.env.example` u repou;
  - CSRF za Inertia forme;
  - CSP sa dozvoljenim domenima pločica (OpenFreeMap, AWS terrain).

---

## 15. Nefunkcionalni zahtjevi

| ID | Zahtjev | Cilj i kako se provjerava |
|---|---|---|
| NFR-1 | Ažurnost | prognoza i satelit za sačuvane krovove osvježeni bar jednom na sat; vidljivo vrijeme posljednjeg upisa |
| NFR-2 | Odziv | procjena za novi krov < 5 s; isti krov iz keša < 1 s |
| NFR-3 | Otpornost | kad PVGIS ili Open-Meteo ne odgovori: jasna poruka i posljednji podatak sa datumom, nikad izmišljena vrijednost |
| NFR-4 | Provjerljiva tačnost | odstupanje prije i poslije kalibracije; greška geometrije mjerena na kontrolnoj grupi od 20 krovova; `/validate` naspram PVGIS-a |
| NFR-5 | Sljedivost | svaka konstanta u `parameters` ima izvor i datum važenja |
| NFR-6 | Zaštita podataka | email i proizvodnja vidljivi samo vlasniku; JMB nikad na serveru |
| NFR-7 | Limiti API-ja | Open-Meteo < 10.000 poziva/dan (po ćeliji, keš); PVGIS ≤ 30 poziva/s (keš); Nominatim ≤ 1 zahtjev/s |
| NFR-8 | Licence | atribucije na mapi i na stranici Izvori (sekcija 18) |
| NFR-9 | Upotrebljivost | responzivno; crnogorski, latinica, ijekavica |
| NFR-10 | Dostupnost | javni domen sa HTTPS-om; kod na GitHub-u sa uputstvom za pokretanje |

---

## 16. Testovi i validacija

- **Jedinični testovi (PHP):**
  - azimut iz obrisa (pravougaonik orijentisan sjever-jug i istok-zapad, rotiran 30°);
  - konverzija aspect ↔ kompas;
  - pravila R1–R12 (granični slučajevi 16 i 50 kW, priključna snaga, monofazni);
  - ušteda (višak naspram potrošnje, nedjelja po nižoj tarifi);
  - kalibracija (granice 0,6–1,1, manje od 14 dana podataka = nema k).
- **pv-engine (pytest):**
  - `/simulate` daje nulu noću;
  - `DNI = 0` kad je sunce ispod horizonta;
  - `/validate` za 2 tačke u Podgorici daje razliku naspram PVGIS-a od nekoliko procenata. Rezultat ide u izvještaj.
- **Feature testovi:** policy „vlasnik" (pokušaj tuđeg krova = 404/403), throttle, magic link (istekao, iskorišćen).
- **Ručna provjera:**
  - procjena za 3 poznate zgrade;
  - CSV uvoz;
  - PDF paket otvoren i upoređen sa originalnim CEDIS obrascem;
  - mapa na telefonu.
- **Kontrolna grupa (radi tim):** 20 krovova (10 kosih, 10 ravnih) sa poznatom orijentacijom i nagibom. Mjeri se greška azimuta (°) i razlika u proizvodnji (%). Aplikacija treba skriptu ili stranicu koja to izračuna iz CSV-a (`building_id, true_aspect, true_tilt`).

---

## 17. Deploy

- Docker Compose na VPS-u; Caddy sa automatskim HTTPS-om za domen tima. **OTVORENO:** domen i VPS daje tim.
- `.env.example`:
  - `APP_URL`, `DB_*`, `REDIS_*`;
  - `MAIL_*` (SMTP za magic link; lokalno `log`);
  - `PV_ENGINE_URL`, `NOMINATIM_USER_AGENT`;
  - `OVERTURE_RELEASE`, `IMPORT_BBOX`;
  - `LLM_ENABLED=false`.
- Seed `parameters` sa svim ključevima iz sekcija 6–8, sa izvorom ili `needs_source = true`.
- `README.md` repoa: pokretanje lokalno (`docker compose up`), uvoz zgrada, pravljenje pločica, pokretanje poslova, arhitektura, izvori i atribucije.
- **Posao svakog sata pustiti na produkciji najkasnije 5.12.**, makar samo sa prognozom i satelitom. Poslije predaje provjeriti da linkovi (domen, repo) rade.

---

## 18. Atribucije (obavezno, na mapi i na stranici Izvori)

- „© OpenStreetMap contributors" (ODbL); Overture Maps Foundation (buildings).
- OpenFreeMap (podloga).
- Terrain: „Europe terrain data produced using Copernicus data and information funded by the European Union - EU-DEM layers"; Mapzen / AWS Terrain Tiles.
- Weather data by Open-Meteo.com (CC BY 4.0).
- PVGIS © European Union (EU JRC).
- CEDIS Procedura 153-DEV; Zakon o OIE (Sl. list CG 82/24); Zakon o izgradnji objekata (114/26).

---

## 19. Redoslijed rada do 11.12.

| Kada | Šta |
|---|---|
| 1.–2.12. | Repo, Docker Compose, Laravel + Inertia + React, PostGIS; uvoz Overture zgrada sa statistikom; `buildings.pmtiles`; 3D mapa (podloga, zgrade, teren, hillshade, nebo); klik na zgradu |
| 2.–4.12. | Geometrija krova, PVGIS klijent + horizont terena, `POST /api/assess`, ekspertni sistem R1–R8, isplativost; ekrani 2 i 3; `parameters` sa izvorima |
| 4.–5.12. | Open-Meteo klijenti (prognoza, satelit), pv-engine `/simulate` i `/validate`, `FetchHourlySeries` po ćelijama; **deploy na produkciju i pokrenut posao svakog sata do 5.12.** |
| 6.–8.12. | Magic link, čuvanje krova, ekran „Moj krov", unos proizvodnje i CSV, kalibracija, horizont od zgrada (FR-17) |
| 8.–10.12. | Vođeni chatbot (FR-22), paket dokumenata u pregledaču (FR-20, FR-21), R9–R12 |
| 10.–11.12. | Sigurnosni pregled, throttle, testovi, polish UI-ja, README repoa, provjera linkova; predaja do 23:59 |

P2 stavke se ne počinju dok P0 i P1 ne rade na produkciji.

---

## 20. Otvoreno (pitati tim, ne izmišljati)

1. EPCG cijene energije VT/NT za 2026. i REGAGEN mrežarina; promjena 1.1.2027.
2. Emisioni faktor: IFI 0,83 ili prosjek mreže 0,26–0,36 kg/kWh.
3. `usable_factor`, `panel_wp_per_m2`, `gamma_pdc`, `assumed_building_height`: vrijednosti i izvor (deklaracija panela).
4. Procenti EPCG popusta (38% i 21,5%) i ko ih ostvaruje: potvrditi u primarnom izvoru.
5. Domen, VPS, SMTP nalog.
6. Opštinski obrazac prijave građenja (Podgorica) i saglasnost etažnih vlasnika.
7. Pokrivenost visina u Overture za Podgoricu (iz statistike uvoza).

---

## 21. Izvori (provjereno 11.11., 26.11. i 27.11.2026.)

- PVGIS API: https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis/getting-started-pvgis/api-non-interactive-service_en
- Open-Meteo Forecast: https://open-meteo.com/en/docs · Satellite: https://open-meteo.com/en/docs/satellite-radiation-api
- Overture buildings: https://docs.overturemaps.org/guides/buildings
- pvlib: `pvwatts_dc`, `temperature.faiman`, `irradiance.get_total_irradiance` (pvlib-python dokumentacija)
- MapLibre GL JS primjeri: 3D zgrade, 3D teren, nebo; PMTiles; tippecanoe
- AWS Terrain Tiles (Registry of Open Data on AWS)
- Nominatim usage policy: https://operations.osmfoundation.org/policies/nominatim/
- Zakon o korišćenju energije iz obnovljivih izvora (Sl. list CG 82/24): https://cedis.me/wp-content/uploads/2025/05/Zakon-o-koriscenju-energije-iz-obnovljivih-izvora.pdf
- CEDIS Procedura 153-DEV v1: https://cedis.me/wp-content/uploads/2026/04/ID-153-DEV-V1-Procedura-o-pojednostavljenom-postupku-prikljucenja-kupaca-proizvodaca-na-distributivni-sistem.pdf
- CEDIS Regulativa: https://cedis.me/regulativa/
- Zakon o izgradnji objekata, prečišćen tekst sa izmjenama 114/26: https://www.ingkomora.me/cms/public/dokumenta/8156b8bbf3bf55b9b2b69b9b789d15bc.pdf
- Pravilnik o organizaciji zajedničkog djelovanja kupaca-proizvođača: https://www.sluzbenilist.me/propisi/394730/download
- Zakon o energetici (Sl. list CG 28/25), čl. 99 i 102 (pravo kupca na podatke): https://regagen.co.me/wp-content/uploads/2025/10/Zakon-o-energetici.pdf
- Projektna dokumentacija tima: https://claude.ai/artifact/MvHeGT9SeqNYcnDBpUfAr4