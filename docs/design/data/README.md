# Stvarni podaci za dizajn

`real-data.json` drži podatke kojima dizajn zamjenjuje privremene brojeve, adrese i nazive. Sve je za jedan stvaran krov: zgrada na parceli **2090/144, K.O. Podgorica III**, kod ugla Dositeja Obradovića i Aerodromske u Podgorici.

## Šta je šta

| Dio | Vrsta | Izvor |
|---|---|---|
| `roof` | stvarno | eMapa `/api/parcele/at` (obris, površina 159,93 m², visina 12 m, dvovodni krov, parcela, K.O.); azimut je izračunat iz obrisa po SPEC §6.1 (sljeme 144°, bira se jugozapadna voda → aspect 54°) |
| `roof.nearby_*` | stvarno | eMapa adrese i ulice (bulk od 4.12.) |
| `horizon` | stvarno | PVGIS `printhorizon` (teren); zgrade još nijesu izračunate |
| `pvgis` | stvarno | PVGIS 5.3 PVcalc za ovaj krov: **1.280 kWh/kWp godišnje**; za 3,9 kWp ≈ 4.994 kWh |
| `example_inputs` | **primjer unosa** | ono što bi korisnik upisao (5.000 kWh/god, 11 kW, trofazno, kuća) — u UI-ju je to unos, ne podatak iz izvora |
| `recommendation` | izračunato | pravila iz SPEC §7 nad gornjim podacima (R1 → 3,9 kWp) |
| `economics` | **nepotvrđeno** | investicija ~1.000 €/kWp nosi oznaku „nepotvrđeno"; ušteda i rok povrata nemaju broj dok tim ne upiše tarife; CO₂ ima tri vrijednosti dok tim ne izabere faktor |
| `monitoring.daily`, `hourly_today_tomorrow`, `best_hours` | stvarno, izračunato | Open-Meteo prognoza i satelit za ćeliju krova, kroz model iz SPEC §6.4 (pvlib) za sistem 3,9 kWp; preuzeto u vrijeme iz `last_refresh_utc` |
| `monitoring.actual`, `calibration_k` | **nema unosa** | korisnik još nije unio stvarnu proizvodnju; prikazati to stanje |
| `pvgis_orientation_table_spec_6_1` | stvarno | SPEC §6.1 (landing poglavlje 3) |

## Pravila za dizajn

- Na glavnim ekranima koristi ove vrijednosti, sa formatom brojeva za crnogorski (1.280, 3,9).
- Gdje je vrijednost `null` ili `needs_source: true`, prikaži stanje („čeka potvrdu tarife", „nepotvrđeno", „nema unosa"), ne broj.
- Za današnji dan izmjereno je zbir do sada (dan u toku) — tako ga i označi.
- Ako trebaš popunjeno stanje stvarne proizvodnje, napravi jedan poseban okvir varijante označen kao primjer.
