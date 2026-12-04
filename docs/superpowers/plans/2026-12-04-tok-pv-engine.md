# Tok `pv-engine` — plan implementacije

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Implementirati `POST /simulate` i `POST /validate` u pv-engine-u. `/simulate` računa satnu proizvodnju krova po modelu iz SPEC §6.4 (pvlib), isto za prognozu i za satelit. `/validate` poredi godišnju proizvodnju sa PVGIS-om.

**Architecture:** Čiste funkcije u četiri modula. `conventions.py` drži azimut, horizont i vrijeme. `model.py` računa kWh po satu za jedan krov i jednu vremensku seriju. `simulate.py` i `validate.py` pretvaraju zahtjev u odgovor preko Pydantic šema Faze A. `main.py` samo povezuje rute. Sve brojke modela dolaze iz zahtjeva (`model` i polja krova); pv-engine ne zove mrežu i ne čita bazu. Tačnost dokazuju tri regresije: satne i dnevne vrijednosti krova 2090/144 iz `docs/design/data/real-data.json` i PVGIS TMY za dvije tačke u Podgorici.

**Tech Stack:** Python 3.12, FastAPI, Pydantic v2, pvlib, pandas, numpy, pytest, httpx (`TestClient`), `uv` (verzije zaključane u Fazi A, `pv-engine/uv.lock`).

**Spec:** `docs/superpowers/specs/2026-12-04-voltis-design.md` (§4, §6.4) i `docs/SPEC.md` (§5.1, §6.4, §16). Ugovor je u planu Faze A (`2026-12-04-faza-a-temelj.md`): Task 11 (`pv-engine/pv_engine/schemas.py`) i Task 7 (`SimulateRequest`, `ValidateRequest`, `ValidateResult`, `WeatherHour`). Podaci: `docs/design/data/real-data.json` i `tests/Fixtures/sources/{om_forecast,om_satellite,pvgis_roof}.json`.

## Global Constraints

- pv-engine je „isti za prognozu i satelit, bez spoljnih poziva, bez konstanti u kodu" (dizajn spec §6.4). `albedo`, `faiman_u0` i `faiman_u1` dolaze iz `request.model`, a `gamma_pdc` i `loss` iz krova. Prosljeđuju se pvlib-u eksplicitno; ne oslanjaj se na pvlib podrazumijevane vrijednosti.
- Model (SPEC §6.4):
  - sunce za sredinu sata;
  - `DNI = 0` kad je sunce ispod horizonta krova;
  - `get_total_irradiance(..., model="isotropic", albedo=model.albedo)`;
  - Faiman;
  - PVWatts `P_dc = G_poa/1000 · P_dc0 · [1 + γ·(T_cell − 25)]`;
  - `P = P_dc · (1 − loss)`.
- Konvencije (dizajn spec §4):
  - `pvlib_az = (aspect + 180) mod 360` (aspect 0 = jug, −90 = istok, 90 = zapad, ±180 = sjever);
  - horizont je 36 vrijednosti od sjevera u smjeru kazaljke, na 10°; `roof.horizon` je kombinovani horizont krova (`roofs.horizon_json`, `list<float>` od 36);
  - `ts` je kraj sata u UTC, a položaj sunca se računa za `ts − 30 min`;
  - za PVGIS TMY ugovor (Faza A, Task 7, `WeatherHour`) propisuje `ts = time(UTC) + irradiance_time_offset h + 30 min`, pa `ts − 30 min` pada u trenutak PVGIS zračenja. pv-engine i tada samo oduzima 30 min, bez posebnog slučaja za TMY;
  - albedo 0,2 i izotropno nebo dolaze iz zahtjeva.
- Šeme Faze A (Task 11) garantuju dvije stvari na koje se ovaj plan oslanja: `WeatherHourIn.ts` prima `datetime` sa bilo kojim pomakom i normalizuje ga u UTC, a `RoofIn.aspect` prima −180..180 **uključivo**. Task 1 to provjerava; ako ne važi, tok staje i javlja (ne dira `schemas.py`).
- `/validate` prag (odluka tima, 4.12.2026): razlika naspram PVGIS-a do **6 %** u oba smjera važi kao „nekoliko procenata" iz SPEC §6.4. Izmjereno: krov 2090/144 +5,5 %, centar Podgorice +4,0 %. Prag se ne povećava, a model se ne mijenja da bi se razlika smanjila. Rezultat ide u izvještaj: tok šalje brojeve u završnoj poruci (Task 6), a `voltis:validate` nad živim servisima i upis u izvještaj radi orkestrator u Fazi C.
- Odgovor `/simulate`: `ts` je isti trenutak kao ulazni `ts` (kraj sata, ne sredina), u UTC sa `Z`.
- Tok mijenja **samo** `pv-engine/pv_engine/` (osim `schemas.py`) i `pv-engine/tests/`. Ne dira `pyproject.toml`, `uv.lock` ni `schemas.py`. Dostupne zavisnosti su `fastapi`, `uvicorn`, `pydantic`, `pvlib`, `pandas`, `numpy`, a za razvoj `pytest` i `httpx`. Za sve ostalo javi `hc send t151`.
- Nijedan test ne izlazi na mrežu. Jedini mrežni korak je jednokratno snimanje PVGIS TMY u Task 5, van pytest-a.
- `GET /health` i port 8001 ostaju kako ih je napravila Faza A.
- Kod, imena i poruke u API-ju su na engleskom.

## Review Focus

1. **Vrijeme sa pomakom ili pogrešan trenutak sunca.** Laravel može poslati `2026-12-04T12:00:00+01:00`, a model može računati sunce za `ts` umjesto za `ts − 30 min`. Kriva je tada pomjerena za sat. Šema Faze A normalizuje `ts` u UTC (provjera u Task 1), `weather_frame` pravi UTC indeks, a sunce se računa za sredinu prethodnog sata. Testovi: `test_weather_frame_converts_offsets_to_utc_and_keeps_order` (Task 2), `test_matches_design_hourly_values` (Task 3), `test_offset_timestamps_come_back_in_utc` (Task 4).
2. **Ćelija bez serije.** Open-Meteo može pasti za jednu ćeliju, pa njen ključ ne stigne u `series`. Ostali krovovi i dalje dobijaju rezultat, a taj krov dobija `hours: []` uz status 200. Test: `test_roof_without_series_gets_empty_hours` (Task 4).
3. **Parametri iz zahtjeva se ignorišu.** Ako model koristi pvlib podrazumijevane vrijednosti, izmjena u tabeli `parameters` nema efekta. Test: `test_uses_request_parameters` (Task 3).
4. **Noć i sunce iza brda.** Noću je rezultat tačno 0. Kad je sunce ispod horizonta krova, ostaje samo difuzno zračenje. Rezultat nikad nije negativan. Testovi: `test_night_hour_is_zero` i `test_dni_ignored_when_sun_below_roof_horizon` (Task 3).
5. **`pvgis_kwh_year` 0 ili negativan.** Odgovor je 422, ne 500 zbog dijeljenja nulom. Test: `test_validate_rejects_non_positive_pvgis_yield` (Task 5).
6. **Razlika naspram PVGIS-a preko praga tima (6 %).** Uzrok je u kodu (azimut, jedinice, vremenska zona — SPEC §6.4), a ne u pragu. Ne povećava se prag i ne dodaje se gubitak koji SPEC §6.4 ne propisuje. Test: `test_validate_stays_within_team_threshold_of_pvgis` (Task 5).

---

### Task 1: Provjera okruženja

**Files:** – (samo provjera)

- [ ] **Step 1: Grana i tag.** Pokreni `git rev-parse --abbrev-ref HEAD && git describe --tags`. Očekuje se `stream/pv-engine` i opis koji počinje sa `faza-a`.
- [ ] **Step 2: Testovi Faze A.** Pokreni `php artisan test --compact`. Očekuje se da nema FAIL-ova, samo PASS i SKIPPED sa razlogom `tok: …`.
- [ ] **Step 3: pv-engine Faze A.** Pokreni `cd pv-engine && uv sync && uv run pytest -v`. Očekuje se PASS za `test_health`, `test_rejects_horizon_with_35_values` i `test_accepts_simulate_fixture_shape`.
- [ ] **Step 4: Šeme odgovaraju ovom planu.** Pokreni:

```bash
cd pv-engine && uv run python -c "
from pv_engine.schemas import ModelParams, RoofIn, WeatherHourIn, SimulateRequest, HourKwh, RoofResult, SimulateResponse, ValidateRequest, ValidateResponse
for m in (ModelParams, RoofIn, WeatherHourIn, SimulateRequest, HourKwh, RoofResult, SimulateResponse, ValidateRequest, ValidateResponse): print(m.__name__, sorted(m.model_fields))
import pvlib; print('pvlib', pvlib.__version__)"
```

Očekuje se:

- `RoofIn ['aspect', 'cell', 'gamma_pdc', 'horizon', 'id', 'kwp', 'lat', 'lon', 'loss', 'tilt']`
- `WeatherHourIn ['dhi', 'dni', 'ghi', 'temp', 'ts', 'wind']`
- `ModelParams ['albedo', 'faiman_u0', 'faiman_u1']`
- `SimulateRequest ['model', 'roofs', 'series']`
- `HourKwh ['kwh', 'ts']`
- `RoofResult ['hours', 'roof_id']`
- `SimulateResponse ['results']`
- `ValidateRequest ['model', 'pvgis_kwh_year', 'roof', 'tmy']`
- `ValidateResponse ['diff_pct', 'engine_kwh_year', 'pvgis_kwh_year']`

Zapiši verziju pvlib-a. Ako se neko ime razlikuje, stani i javi `hc send t151 "tok pv-engine: šeme se razlikuju od plana: <razlika>"`.

Zatim provjeri ponašanje šema na koje se oslanjaju testovi u Task 2–4 (pomak u `ts`, `aspect` ±180):

```bash
cd pv-engine && uv run python -c "
from datetime import datetime, timezone
from pv_engine.schemas import RoofIn, WeatherHourIn
h = WeatherHourIn.model_validate({'ts': '2026-12-04T12:00:00+01:00', 'ghi': 1, 'dni': 1, 'dhi': 1, 'temp': 1, 'wind': 1})
print(h.ts == datetime(2026, 12, 4, 11, tzinfo=timezone.utc), h.ts.utcoffset())
base = {'id': 'x', 'cell': 'c', 'lat': 42.4, 'lon': 19.3, 'tilt': 30, 'kwp': 1, 'gamma_pdc': -0.0035, 'loss': 0.14, 'horizon': [0.0] * 36}
print([RoofIn.model_validate({**base, 'aspect': a}).aspect for a in (-180, 180)])"
```

Očekuje se `True 0:00:00` i `[-180.0, 180.0]`. Ako ne, stani i javi `hc send t151 "tok pv-engine: schemas.py ne radi po Fazi A Task 11: <izlaz>"`.

- [ ] **Step 5: Ulazni podaci postoje.** Pokreni `ls tests/Fixtures/sources/{om_forecast,om_satellite,pvgis_roof}.json docs/design/data/real-data.json pv-engine/tests/fixtures/simulate_request.json pv-engine/tests/conftest.py`. Svi fajlovi moraju postojati osim `conftest.py`. Ako `conftest.py` postoji, Task 2 ga dopunjuje umjesto da ga pravi.

---

### Task 2: Konvencije (azimut, horizont, vrijeme)

**Files:**
- Create: `pv-engine/pv_engine/conventions.py`
- Create: `pv-engine/tests/conftest.py`
- Test: `pv-engine/tests/test_conventions.py`

**Interfaces:**
- Consumes: `pv_engine.schemas.WeatherHourIn` (Faza A).
- Produces:
  - `pvlib_azimuth(aspect_deg: float) -> float` vraća `(aspect + 180) % 360`, u opsegu [0, 360).
  - `horizon_elevation(horizon: Sequence[float], azimuth_deg: np.ndarray) -> np.ndarray`: `horizon[i]` je visina horizonta u ° na kompasu `10·i`. Interpolacija je linearna i periodična: između 350° i 360° ide od `horizon[35]` do `horizon[0]`.
  - `weather_frame(hours: Sequence[WeatherHourIn]) -> pd.DataFrame`:
    - indeks je `DatetimeIndex` u UTC, u redosljedu ulaza;
    - kolone su `ghi, dni, dhi, temp, wind` (float);
    - indeks se pravi sa `pd.to_datetime([h.ts for h in hours], utc=True)`. Šema Faze A već normalizuje `ts` u UTC, pa je ovo osigurač, a ne posebna logika.
  - `solar_times(index: pd.DatetimeIndex) -> pd.DatetimeIndex` vraća `index − 30 min`.
  - `conftest.py`:
    - `REPO_ROOT = Path(__file__).resolve().parents[2]`;
    - fixture `real_data` (scope `session`) je JSON iz `REPO_ROOT / "docs/design/data/real-data.json"`;
    - fixture `make_hour` vraća funkciju `(ts: str, ghi: float, dni: float, dhi: float, temp: float = 10.0, wind: float = 1.0) -> dict` sa ključevima `WeatherHourIn`.

- [ ] **Step 1: Napiši testove koji padaju** (`tests/test_conventions.py`)

```python
import numpy as np
import pandas as pd
import pytest

from pv_engine.conventions import horizon_elevation, pvlib_azimuth, solar_times, weather_frame
from pv_engine.schemas import WeatherHourIn


@pytest.mark.parametrize(("aspect", "azimuth"), [(0, 180), (-90, 90), (90, 270), (180, 0), (-180, 0), (54, 234)])
def test_pvlib_azimuth(aspect, azimuth):
    assert pvlib_azimuth(aspect) == azimuth


def test_horizon_elevation_interpolates_and_wraps_north():
    ramp = [float(i) for i in range(36)]  # 0 at 0°, 1 at 10°, …, 35 at 350°
    got = horizon_elevation(ramp, np.array([0.0, 15.0, 350.0, 355.0, 360.0]))
    assert got == pytest.approx([0.0, 1.5, 35.0, 17.5, 0.0])


def test_horizon_elevation_on_showcase_terrain(real_data):
    terrain = real_data["horizon"]["terrain_36_from_north_cw"]
    assert horizon_elevation(terrain, np.array([0.0, 5.0, 70.0])) == pytest.approx([3.8, 3.95, 5.3])


def test_weather_frame_converts_offsets_to_utc_and_keeps_order(make_hour):
    hours = [
        WeatherHourIn.model_validate(make_hour("2026-12-04T11:00:00+01:00", 357.0, 635.9, 103.0)),
        WeatherHourIn.model_validate(make_hour("2026-12-04T09:00:00Z", 280.0, 600.0, 90.0)),
    ]
    frame = weather_frame(hours)
    assert str(frame.index.tz) == "UTC"
    assert list(frame.index) == [pd.Timestamp("2026-12-04T10:00:00Z"), pd.Timestamp("2026-12-04T09:00:00Z")]
    assert list(frame.columns) == ["ghi", "dni", "dhi", "temp", "wind"]
    assert frame["ghi"].tolist() == [357.0, 280.0]


def test_solar_times_are_half_an_hour_before_ts():
    index = pd.DatetimeIndex([pd.Timestamp("2026-12-04T10:00:00Z")])
    assert list(solar_times(index)) == [pd.Timestamp("2026-12-04T09:30:00Z")]
```

- [ ] **Step 2: Pokreni testove; očekuje se FAIL.** Komanda: `cd pv-engine && uv run pytest tests/test_conventions.py -v`. Pada sa `ModuleNotFoundError: No module named 'pv_engine.conventions'`.
- [ ] **Step 3: Implementiraj.** Napiši `conftest.py` i četiri funkcije iz Interfaces u `pv_engine/conventions.py`. Interpolaciju uradi sa `np.interp(azimuth % 360, [0, 10, …, 360], [*horizon, horizon[0]])`.
- [ ] **Step 4: Pokreni testove; očekuje se PASS.** Ista komanda kao u Step 2.
- [ ] **Step 5: Commit**

```bash
git add pv-engine/pv_engine/conventions.py pv-engine/tests/conftest.py pv-engine/tests/test_conventions.py
git commit -m "feat(pv-engine): azimuth, horizon and time conventions"
```

---

### Task 3: Satni model krova

**Files:**
- Create: `pv-engine/pv_engine/model.py`
- Modify: `pv-engine/tests/conftest.py`
- Test: `pv-engine/tests/test_model.py`

**Interfaces:**
- Consumes: `pvlib_azimuth`, `horizon_elevation`, `weather_frame` i `solar_times` (Task 2); `RoofIn` i `ModelParams` (Faza A).
- Produces: `roof_hourly_kwh(roof: RoofIn, weather: pd.DataFrame, model: ModelParams) -> pd.Series`. Indeks je `weather.index`, a vrijednost je kWh za sat koji se završava u `ts`, uvijek ≥ 0.
- Nove fixture u `conftest.py`:
  - `model_params` je `{"albedo": 0.2, "faiman_u0": 25.0, "faiman_u1": 6.84}` (vrijednosti iz `ParametersSeeder`-a; to su test podaci, ne kod).
  - `showcase_roof` je fabrika `(**overrides) -> dict`. Podrazumijevano: `{"id": "2090/144", "cell": "42.4375_19.2875", "lat": 42.43226, "lon": 19.27724, "tilt": 30.0, "aspect": 54.0, "kwp": 3.9, "gamma_pdc": -0.0035, "loss": 0.14, "horizon": real_data["horizon"]["terrain_36_from_north_cw"]}`.
  - `forecast_hours` (scope `session`) je svih 384 sata iz `REPO_ROOT / "tests/Fixtures/sources/om_forecast.json"` kao dict `WeatherHourIn`:
    - `ts = time + ":00Z"`;
    - `ghi = shortwave_radiation`, `dni = direct_normal_irradiance`, `dhi = diffuse_radiation`;
    - `temp = temperature_2m`, `wind = wind_speed_10m`.
  - `satellite_hours` (scope `session`) su sati iz `om_satellite.json` u kojima nijedna od tri komponente zračenja nije `null` (346 od 360). Satelit nema temperaturu ni vjetar, pa se `temp` i `wind` uzimaju iz `forecast_hours` za isti `ts`, kao u `real-data.json`.

- [ ] **Step 1: Napiši testove koji padaju** (`tests/test_model.py`). Referentne vrijednosti su izračunate 4.12. sa pvlib 0.16.1 po SPEC §6.4.

```python
import pandas as pd
import pytest

from pv_engine.conventions import weather_frame
from pv_engine.model import roof_hourly_kwh
from pv_engine.schemas import ModelParams, RoofIn, WeatherHourIn

NOON = "2026-12-04T11:00:00Z"     # sun at 10:30 UTC: elevation ≈ 25.3°, azimuth ≈ 179°
MORNING = "2026-12-04T08:00:00Z"  # sun at 07:30 UTC: elevation ≈ 12.9°, azimuth ≈ 137°
FLAT = [0.0] * 36


def run(roof: dict, hours: list[dict], model: dict) -> pd.Series:
    frame = weather_frame([WeatherHourIn.model_validate(h) for h in hours])
    return roof_hourly_kwh(RoofIn.model_validate(roof), frame, ModelParams.model_validate(model))


def test_single_hour_matches_reference(showcase_roof, make_hour, model_params):
    kwh = run(showcase_roof(aspect=0.0, horizon=FLAT), [make_hour(NOON, 400, 600, 100)], model_params)
    assert kwh.iloc[0] == pytest.approx(1.961, abs=0.002)


def test_night_hour_is_zero(showcase_roof, make_hour, model_params):
    kwh = run(showcase_roof(), [make_hour("2026-12-04T00:00:00Z", 0, 0, 0, temp=2.0)], model_params)
    assert kwh.iloc[0] == 0.0


def test_dni_ignored_when_sun_below_roof_horizon(showcase_roof, make_hour, model_params):
    blocked = run(showcase_roof(aspect=0.0, horizon=[60.0] * 36), [make_hour(NOON, 400, 600, 100)], model_params).iloc[0]
    no_beam = run(showcase_roof(aspect=0.0, horizon=FLAT), [make_hour(NOON, 400, 0, 100)], model_params).iloc[0]
    open_sky = run(showcase_roof(aspect=0.0, horizon=FLAT), [make_hour(NOON, 400, 600, 100)], model_params).iloc[0]
    assert blocked == pytest.approx(no_beam, abs=1e-6)
    assert blocked == pytest.approx(0.345, abs=0.002)
    assert open_sky > blocked + 1.0


def test_aspect_convention(showcase_roof, make_hour, model_params):
    def at(ts: str, aspect: float, ghi: float, dni: float, dhi: float) -> float:
        return run(showcase_roof(aspect=aspect, horizon=FLAT), [make_hour(ts, ghi, dni, dhi)], model_params).iloc[0]

    assert at(NOON, 180.0, 400, 600, 100) == pytest.approx(0.345, abs=0.002)  # north, beam behind the panel
    assert at(NOON, -180.0, 400, 600, 100) == at(NOON, 180.0, 400, 600, 100)
    assert at(MORNING, -90.0, 100, 400, 40) == pytest.approx(0.854, abs=0.002)  # east in the morning
    assert at(MORNING, 90.0, 100, 400, 40) == pytest.approx(0.136, abs=0.002)  # west in the morning


def test_uses_request_parameters(showcase_roof, make_hour, model_params):
    hot = [make_hour(NOON, 400, 600, 100, temp=30.0)]
    south = showcase_roof(aspect=0.0, horizon=FLAT)
    base = run(south, hot, model_params).iloc[0]
    assert base == pytest.approx(1.822, abs=0.002)
    assert run(south, hot, {**model_params, "albedo": 0.5}).iloc[0] == pytest.approx(1.845, abs=0.002)
    assert run(south, hot, {**model_params, "faiman_u0": 50.0}).iloc[0] == pytest.approx(1.879, abs=0.002)
    assert run(south, hot, {**model_params, "faiman_u1": 0.0}).iloc[0] == pytest.approx(1.787, abs=0.002)
    assert run({**south, "gamma_pdc": 0.0}, hot, model_params).iloc[0] == pytest.approx(1.986, abs=0.002)
    assert run({**south, "loss": 0.0}, hot, model_params).iloc[0] == pytest.approx(base / 0.86, rel=1e-9)


def test_matches_design_hourly_values(showcase_roof, forecast_hours, model_params, real_data):
    kwh = run(showcase_roof(), forecast_hours, model_params)
    rows = real_data["monitoring"]["hourly_today_tomorrow"]
    assert len(rows) == 48
    for row in rows:
        ts = pd.Timestamp(row["ts_local"], tz="Europe/Podgorica").tz_convert("UTC")
        assert kwh[ts] == pytest.approx(row["kwh"], abs=0.01), row["ts_local"]


@pytest.mark.parametrize(("column", "series_fixture", "days"), [
    ("expected_kwh", "forecast_hours", 16),
    ("measured_kwh", "satellite_hours", 15),
])
def test_daily_sums_match_design_data(column, series_fixture, days, request, showcase_roof, model_params, real_data):
    kwh = run(showcase_roof(), request.getfixturevalue(series_fixture), model_params)
    daily = kwh.groupby(kwh.index.tz_convert("Europe/Podgorica").strftime("%Y-%m-%d")).sum()
    rows = [r for r in real_data["monitoring"]["daily"] if r[column] is not None]
    assert len(rows) == days
    for row in rows:
        assert daily[row["day"]] == pytest.approx(row[column], abs=0.06), row["day"]
```

- [ ] **Step 2: Pokreni testove; očekuje se FAIL.** Komanda: `cd pv-engine && uv run pytest tests/test_model.py -v`. Pada sa `ModuleNotFoundError: No module named 'pv_engine.model'`.
- [ ] **Step 3: Implementiraj `roof_hourly_kwh` u `pv_engine/model.py`** redom (SPEC §6.4):
  1. `sun = pvlib.solarposition.get_solarposition(solar_times(weather.index), roof.lat, roof.lon)`.
  2. `dni = 0` tamo gdje je `sun["apparent_elevation"] < horizon_elevation(roof.horizon, sun["azimuth"])`, inače `weather.dni`. `ghi` i `dhi` ostaju nepromijenjeni.
  3. `poa = pvlib.irradiance.get_total_irradiance(roof.tilt, pvlib_azimuth(roof.aspect), sun["apparent_zenith"], sun["azimuth"], dni, ghi, dhi, albedo=model.albedo, model="isotropic")["poa_global"]`.
  4. `t_cell = pvlib.temperature.faiman(poa, temp, wind, model.faiman_u0, model.faiman_u1)`.
  5. `p_dc = pvlib.pvsystem.pvwatts_dc(poa, t_cell, roof.kwp * 1000, roof.gamma_pdc)`. Koristi pozicione argumente, jer se ime prvog parametra mijenjalo između verzija pvlib-a.
  6. `kwh = max(p_dc · (1 − roof.loss), 0) / 1000`. Sat traje 1 h, pa je W·h / 1000 = kWh. Rezultat vrati sa indeksom `weather.index`, ne sa indeksom iz `solar_times`. Koristi numpy nizove (`.to_numpy()`) da se indeksi ne poravnavaju pogrešno.
- [ ] **Step 4: Pokreni testove; očekuje se PASS.** Ista komanda kao u Step 2. Ako `test_matches_design_hourly_values` pada za sate oko podneva, provjeri korake 1 i 3 (`solar_times`, `pvlib_azimuth`). Ne povećavaj toleranciju.
- [ ] **Step 5: Commit**

```bash
git add pv-engine/pv_engine/model.py pv-engine/tests/conftest.py pv-engine/tests/test_model.py
git commit -m "feat(pv-engine): hourly roof model (SPEC 6.4)"
```

---

### Task 4: `POST /simulate`

**Files:**
- Create: `pv-engine/pv_engine/simulate.py`
- Modify: `pv-engine/pv_engine/main.py` (ruta `/simulate` umjesto 501)
- Modify: `pv-engine/tests/conftest.py` (fixture `client` = `TestClient(app)`)
- Modify: `pv-engine/tests/test_api.py`, samo ako ima test koji očekuje 501 za `/simulate`. Tada ga prepravi da očekuje 200 sa `fixtures/simulate_request.json`; ne briši ga.
- Test: `pv-engine/tests/test_simulate.py`

**Interfaces:**
- Consumes: `weather_frame` (Task 2), `roof_hourly_kwh` (Task 3); `SimulateRequest`, `SimulateResponse`, `RoofResult` i `HourKwh` (Faza A).
- Produces: `simulate(request: SimulateRequest) -> SimulateResponse`.
  - Rezultati idu u redosljedu `request.roofs`.
  - `hours` idu u redosljedu ulazne serije ćelije krova, a `kwh` je zaokružen na 4 decimale.
  - Krov čija ćelija nema seriju (nema ključa ili je lista prazna) dobija `RoofResult(roof_id=roof.id, hours=[])`.
  - `weather_frame` se pravi jednom po ćeliji.
- HTTP: `POST /simulate` (`response_model=SimulateResponse`) vraća 200, npr. `{"results": [{"roof_id": "2090/144", "hours": [{"ts": "2026-12-04T09:00:00Z", "kwh": 0.973}]}]}`. Ovo čita `HttpPvEngineClient` toka `series`.

- [ ] **Step 1: Dodaj fixture `client` u `conftest.py` i napiši testove koji padaju** (`tests/test_simulate.py`)

```python
import json
from datetime import datetime
from pathlib import Path

FIXTURE = Path(__file__).parent / "fixtures" / "simulate_request.json"
CELL = "42.4375_19.2875"


def test_simulate_fixture_returns_hours_per_roof(client):
    payload = json.loads(FIXTURE.read_text())
    response = client.post("/simulate", json=payload)
    assert response.status_code == 200
    results = response.json()["results"]
    assert [r["roof_id"] for r in results] == [roof["id"] for roof in payload["roofs"]]
    for roof, result in zip(payload["roofs"], results):
        sent = [datetime.fromisoformat(h["ts"]) for h in payload["series"][roof["cell"]]]
        assert [datetime.fromisoformat(h["ts"]) for h in result["hours"]] == sent
        assert all(h["ts"].endswith("Z") and h["kwh"] >= 0 for h in result["hours"])


def test_roof_without_series_gets_empty_hours(client, showcase_roof, make_hour, model_params):
    payload = {
        "model": model_params,
        "roofs": [showcase_roof(id="a"), showcase_roof(id="b", cell="42.4625_19.2625")],
        "series": {CELL: [make_hour("2026-12-04T11:00:00Z", 357.0, 635.9, 103.0)]},
    }
    response = client.post("/simulate", json=payload)
    assert response.status_code == 200
    first, second = response.json()["results"]
    assert first["roof_id"] == "a" and len(first["hours"]) == 1 and first["hours"][0]["kwh"] > 0
    assert second == {"roof_id": "b", "hours": []}


def test_empty_roofs_return_empty_results(client, model_params):
    response = client.post("/simulate", json={"model": model_params, "roofs": [], "series": {}})
    assert response.status_code == 200
    assert response.json() == {"results": []}


def test_offset_timestamps_come_back_in_utc(client, showcase_roof, make_hour, model_params):
    payload = {
        "model": model_params,
        "roofs": [showcase_roof()],
        "series": {CELL: [make_hour("2026-12-04T12:00:00+01:00", 357.0, 635.9, 103.0)]},
    }
    hours = client.post("/simulate", json=payload).json()["results"][0]["hours"]
    assert hours[0]["ts"] == "2026-12-04T11:00:00Z"
```

- [ ] **Step 2: Pokreni testove; očekuje se FAIL.** Komanda: `cd pv-engine && uv run pytest tests/test_simulate.py -v`. Pada sa `assert 501 == 200`.
- [ ] **Step 3: Implementiraj `simulate` u `pv_engine/simulate.py`.** U `main.py` dodaj `post_simulate(request: SimulateRequest) -> SimulateResponse` kao običan `def`; FastAPI ga izvršava u threadpool-u, jer je račun CPU posao. `HourKwh.ts` dobija UTC `datetime` iz indeksa (`Timestamp.to_pydatetime()`).
- [ ] **Step 4: Pokreni testove; očekuje se PASS.** Komanda: `cd pv-engine && uv run pytest -v`. Prolazi i `test_api.py`.
- [ ] **Step 5: Commit**

```bash
git add pv-engine/pv_engine/simulate.py pv-engine/pv_engine/main.py pv-engine/tests/conftest.py pv-engine/tests/test_simulate.py pv-engine/tests/test_api.py
git commit -m "feat(pv-engine): POST /simulate"
```

---

### Task 5: `POST /validate` i poređenje sa PVGIS-om

**Files:**
- Create: `pv-engine/pv_engine/validate.py`
- Modify: `pv-engine/pv_engine/main.py` (ruta `/validate` umjesto 501)
- Modify: `pv-engine/tests/test_api.py`, samo ako ima test koji očekuje 501 za `/validate`. Tada ga prepravi da očekuje 200; ne briši ga.
- Create: `pv-engine/tests/fixtures/build_validate_fixtures.py`, `pv-engine/tests/fixtures/validate_roof_2090_144.json`, `pv-engine/tests/fixtures/validate_podgorica_center.json`
- Test: `pv-engine/tests/test_validate.py`

**Interfaces:**
- Consumes: `weather_frame` (Task 2), `roof_hourly_kwh` (Task 3); `ValidateRequest` i `ValidateResponse` (Faza A).
- Produces:
  - `class InvalidPvgisYield(ValueError)`.
  - `validate(request: ValidateRequest) -> ValidateResponse`:
    - `engine_kwh_year = round(Σ kWh svih sati iz tmy, 1)`;
    - `pvgis_kwh_year` je ulazna vrijednost;
    - `diff_pct = round((engine − pvgis) / pvgis · 100, 2)`. Negativno znači da engine daje manje; SPEC primjer 1395 naspram 1402 daje −0,5.
    - `pvgis_kwh_year <= 0` baca `InvalidPvgisYield`.
  - HTTP `POST /validate` vraća 200. `InvalidPvgisYield` daje 422 `{"detail": "pvgis_kwh_year must be greater than 0"}`.

- [ ] **Step 1: Snimi PVGIS TMY** (jednom, sa mreže, van pytest-a). Skripta `tests/fixtures/build_validate_fixtures.py` koristi samo standardnu biblioteku (`urllib.request`, `json`). pytest je ne skuplja, jer ime ne počinje sa `test_`. Za svaku tačku pravi JSON oblika `ValidateRequest`:

| Fajl | TMY | Krov (`roof`) | `pvgis_kwh_year` |
|---|---|---|---|
| `validate_roof_2090_144.json` | `https://re.jrc.ec.europa.eu/api/v5_3/tmy?lat=42.43226&lon=19.27724&usehorizon=1&outputformat=json` | kao `showcase_roof` (Task 3), ali `kwp` 1.0 | `outputs.totals.fixed.E_y` iz `tests/Fixtures/sources/pvgis_roof.json` = 1280.4 |
| `validate_podgorica_center.json` | `https://re.jrc.ec.europa.eu/api/v5_3/tmy?lat=42.4411&lon=19.2636&usehorizon=0&outputformat=json` | `id "center"`, `cell "42.4375_19.2625"`, `lat 42.4411`, `lon 19.2636`, `tilt 30.0`, `aspect 0.0`, `kwp 1.0`, `gamma_pdc -0.0035`, `loss 0.14`, `horizon` 36 × `0.0` | `outputs.totals.fixed.E_y` iz `https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=42.4411&lon=19.2636&peakpower=1&loss=14&angle=30&aspect=0&usehorizon=0&outputformat=json` = 1402.48 (4.12.2026; SPEC §6.1 „jug 30°" 1.402) |

Kako se pravi fajl:

- Red `outputs.tmy_hourly[]` postaje sat:
  - `ts` = `time(UTC)` (format `%Y%m%d:%H%M`, UTC) `+ inputs.location.irradiance_time_offset` h `+ 30 min`, zaokruženo na sekundu, ISO sa `Z` (pravilo iz ugovora za TMY, Faza A, Task 7, `WeatherHour`);
  - `ghi = G(h)`, `dni = Gb(n)`, `dhi = Gd(h)`, `temp = T2m`, `wind = WS10m`.
- `model` je `{"albedo": 0.2, "faiman_u0": 25.0, "faiman_u1": 6.84}`.
- U docstring skripte upiši URL-ove i datum preuzimanja.

Pokreni: `cd pv-engine && uv run python tests/fixtures/build_validate_fixtures.py`. Očekuju se dva fajla, svaki sa 8760 sati u `tmy`, i `pvgis_kwh_year` 1280.4 i 1402.48. Ako PVGIS ne odgovori ili `E_y` za centar nije 1402.48, javi `hc send t151` prije daljeg rada.

- [ ] **Step 2: Napiši testove koji padaju** (`tests/test_validate.py`). Prag je odluka tima (Global Constraints): `|diff_pct| ≤ 6`. Izmjereno 4.12. sa pvlib 0.16.1: krov ≈ 1351,2 kWh (+5,5 %), centar ≈ 1458,1 kWh (+4,0 %). Engine daje više jer model iz SPEC §6.4 nema gubitak refleksije (PVGIS `l_aoi` −2,95 %); to je prihvaćeno, pa se IAM gubitak ne dodaje.

```python
import json
from pathlib import Path

import pytest

FIXTURES = Path(__file__).parent / "fixtures"
TEAM_THRESHOLD_PCT = 6.0  # team decision 2026-12-04: "a few percent" in SPEC 6.4 means at most 6 %


@pytest.mark.parametrize(("fixture", "pvgis"), [
    ("validate_roof_2090_144.json", 1280.4),
    ("validate_podgorica_center.json", 1402.48),
])
def test_validate_stays_within_team_threshold_of_pvgis(client, fixture, pvgis):
    payload = json.loads((FIXTURES / fixture).read_text())
    assert len(payload["tmy"]) == 8760
    response = client.post("/validate", json=payload)
    assert response.status_code == 200
    body = response.json()
    assert body["pvgis_kwh_year"] == pvgis
    assert abs(body["diff_pct"]) <= TEAM_THRESHOLD_PCT
    assert body["diff_pct"] == pytest.approx((body["engine_kwh_year"] - pvgis) / pvgis * 100, abs=0.01)


def test_validate_rejects_non_positive_pvgis_yield(client):
    payload = json.loads((FIXTURES / "validate_podgorica_center.json").read_text())
    for bad in (0, -5):
        assert client.post("/validate", json={**payload, "pvgis_kwh_year": bad}).status_code == 422
```

- [ ] **Step 3: Pokreni testove; očekuje se FAIL.** Komanda: `cd pv-engine && uv run pytest tests/test_validate.py -v`. Pada sa `assert 501 == 200`.
- [ ] **Step 4: Implementiraj.** Napiši `validate` u `pv_engine/validate.py`. U `main.py` dodaj `post_validate(request: ValidateRequest) -> ValidateResponse`, gdje `InvalidPvgisYield` postaje `HTTPException(422, "pvgis_kwh_year must be greater than 0")`.
- [ ] **Step 5: Pokreni testove; očekuje se PASS.** Komanda: `cd pv-engine && uv run pytest -v`. Zapiši `engine_kwh_year` i `diff_pct` za obje tačke, jer idu u završnu poruku (Task 6) i odatle u izvještaj. Ako se `diff_pct` razlikuje od izmjerenog (+5,5 % / +4,0 %) za više od 0,5 procentnih poena, test i dalje može proći, ali javi `hc send t151 "tok pv-engine: validate odstupa od izmjerenog: <brojevi>"` prije commita.
- [ ] **Step 6: Commit**

```bash
git add pv-engine/pv_engine/validate.py pv-engine/pv_engine/main.py pv-engine/tests/test_validate.py pv-engine/tests/test_api.py pv-engine/tests/fixtures/build_validate_fixtures.py pv-engine/tests/fixtures/validate_roof_2090_144.json pv-engine/tests/fixtures/validate_podgorica_center.json
git commit -m "feat(pv-engine): POST /validate against PVGIS TMY"
```

---

### Task 6: Završna provjera toka

**Files:** samo skidanje `skip` oznaka sa ugovornih testova ovog toka, ako postoje.

- [ ] **Step 1: Skini `skip` sa ugovornih testova.** Pokreni `grep -rn "tok: pv-engine" tests pv-engine/tests`. Za svaki pogodak ukloni `->skip('tok: pv-engine')` ili `@pytest.mark.skip(reason="tok: pv-engine")` i pokreni taj test. Mora proći. Ako nema pogodaka, korak je gotov.
- [ ] **Step 2: Testovi pv-engine-a.** Pokreni `cd pv-engine && uv run pytest`. Svi moraju proći, bez SKIPPED.
- [ ] **Step 3: Laravel provjere.** Pokreni `php artisan test --compact`; ne smije biti FAIL-ova. Zatim `vendor/bin/pint --dirty --format agent` (bez promjena, jer PHP nije mijenjan) i `vendor/bin/phpstan analyse` (bez grešaka).
- [ ] **Step 4: Vlasništvo.** Pokreni `git diff --name-only faza-a...HEAD`. Svaki red mora počinjati sa `pv-engine/pv_engine/` ili `pv-engine/tests/`, nijedan ne smije biti `pv-engine/pv_engine/schemas.py`, a izuzetak su samo fajlovi iz Step 1.
- [ ] **Step 5: Commit** (samo ako je Step 1 nešto promijenio): `git commit -am "test(pv-engine): enable contract tests"`.
- [ ] **Step 6: Javi orkestratoru.** Pošalji `hc send t151 "tok pv-engine: gotovo, stream/pv-engine, /simulate i /validate rade; validate krov 2090/144 <engine> kWh/kWp (<diff> %), centar <engine> kWh/kWp (<diff> %) naspram PVGIS-a, prag tima 6 %; za izvještaj"`, sa brojevima iz Task 5, Step 5.
