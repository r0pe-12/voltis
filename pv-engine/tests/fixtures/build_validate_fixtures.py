"""Build the /validate regression fixtures from PVGIS 5.3 (run once, by hand; not collected by pytest).

    cd pv-engine && uv run python tests/fixtures/build_validate_fixtures.py

(If uv's Python cannot verify the PVGIS certificate, point it at a CA bundle, e.g.
``SSL_CERT_FILE=/opt/homebrew/etc/ca-certificates/cert.pem``; that is how it was run.)

Downloaded on 2026-12-06 from:

- validate_roof_2090_144.json
  TMY:  https://re.jrc.ec.europa.eu/api/v5_3/tmy?lat=42.43226&lon=19.27724&usehorizon=1&outputformat=json
  PVGIS yield: outputs.totals.fixed.E_y of tests/Fixtures/sources/pvgis_roof.json (1280.4)
- validate_podgorica_center.json
  TMY:  https://re.jrc.ec.europa.eu/api/v5_3/tmy?lat=42.4411&lon=19.2636&usehorizon=0&outputformat=json
  PVGIS yield: outputs.totals.fixed.E_y of
        https://re.jrc.ec.europa.eu/api/v5_3/PVcalc?lat=42.4411&lon=19.2636&peakpower=1&loss=14&angle=30&aspect=0&usehorizon=0&outputformat=json

Each ``outputs.tmy_hourly[]`` row becomes one ``WeatherHourIn``: ``ts`` is ``time(UTC)``
+ ``inputs.location.irradiance_time_offset`` h + 30 min (Phase A Task 7, ``WeatherHour``),
``ghi = G(h)``, ``dni = Gb(n)``, ``dhi = Gd(h)``, ``temp = T2m``, ``wind = WS10m``.
"""

import json
import urllib.request
from datetime import UTC, datetime, timedelta
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO_ROOT = HERE.parents[2]
PVGIS = "https://re.jrc.ec.europa.eu/api/v5_3"
MODEL = {"albedo": 0.2, "faiman_u0": 25.0, "faiman_u1": 6.84}
SHOWCASE_TERRAIN = "docs/design/data/real-data.json"


def fetch(url: str) -> dict:
    with urllib.request.urlopen(url, timeout=120) as response:
        return json.load(response)


def tmy_hours(tmy: dict) -> list[dict]:
    offset = timedelta(hours=float(tmy["inputs"]["location"]["irradiance_time_offset"]))
    hours = []
    for row in tmy["outputs"]["tmy_hourly"]:
        start = datetime.strptime(row["time(UTC)"], "%Y%m%d:%H%M").replace(tzinfo=UTC)
        ts = start + offset + timedelta(minutes=30)
        ts = (ts + timedelta(microseconds=500_000)).replace(microsecond=0)
        hours.append({
            "ts": ts.isoformat().replace("+00:00", "Z"),
            "ghi": row["G(h)"],
            "dni": row["Gb(n)"],
            "dhi": row["Gd(h)"],
            "temp": row["T2m"],
            "wind": row["WS10m"],
        })
    return hours


def write(name: str, roof: dict, tmy_url: str, pvgis_kwh_year: float) -> None:
    payload = {"model": MODEL, "roof": roof, "tmy": tmy_hours(fetch(tmy_url)), "pvgis_kwh_year": pvgis_kwh_year}
    (HERE / name).write_text(json.dumps(payload, indent=1) + "\n")
    print(f"{name}: {len(payload['tmy'])} hours, pvgis_kwh_year {pvgis_kwh_year}")


def main() -> None:
    terrain = json.loads((REPO_ROOT / SHOWCASE_TERRAIN).read_text())["horizon"]["terrain_36_from_north_cw"]
    roof_yield = json.loads((REPO_ROOT / "tests/Fixtures/sources/pvgis_roof.json").read_text())
    write(
        "validate_roof_2090_144.json",
        {
            "id": "2090/144", "cell": "42.4375_19.2875", "lat": 42.43226, "lon": 19.27724,
            "tilt": 30.0, "aspect": 54.0, "kwp": 1.0, "gamma_pdc": -0.0035, "loss": 0.14, "horizon": terrain,
        },
        f"{PVGIS}/tmy?lat=42.43226&lon=19.27724&usehorizon=1&outputformat=json",
        roof_yield["outputs"]["totals"]["fixed"]["E_y"],
    )
    center_yield = fetch(
        f"{PVGIS}/PVcalc?lat=42.4411&lon=19.2636&peakpower=1&loss=14&angle=30&aspect=0&usehorizon=0&outputformat=json"
    )
    write(
        "validate_podgorica_center.json",
        {
            "id": "center", "cell": "42.4375_19.2625", "lat": 42.4411, "lon": 19.2636,
            "tilt": 30.0, "aspect": 0.0, "kwp": 1.0, "gamma_pdc": -0.0035, "loss": 0.14, "horizon": [0.0] * 36,
        },
        f"{PVGIS}/tmy?lat=42.4411&lon=19.2636&usehorizon=0&outputformat=json",
        center_yield["outputs"]["totals"]["fixed"]["E_y"],
    )


if __name__ == "__main__":
    main()
