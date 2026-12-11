import json
from collections.abc import Callable
from pathlib import Path

import pytest
from fastapi.testclient import TestClient

from pv_engine.main import app

REPO_ROOT = Path(__file__).resolve().parents[2]


@pytest.fixture
def client() -> TestClient:
    return TestClient(app)


@pytest.fixture(scope="session")
def real_data() -> dict:
    return json.loads((REPO_ROOT / "docs/design/data/real-data.json").read_text())


@pytest.fixture
def make_hour() -> Callable[..., dict]:
    def make(ts: str, ghi: float, dni: float, dhi: float, temp: float = 10.0, wind: float = 1.0) -> dict:
        return {"ts": ts, "ghi": ghi, "dni": dni, "dhi": dhi, "temp": temp, "wind": wind}

    return make


@pytest.fixture
def model_params() -> dict:
    return {"albedo": 0.2, "faiman_u0": 25.0, "faiman_u1": 6.84}


@pytest.fixture
def showcase_roof(real_data) -> Callable[..., dict]:
    def make(**overrides) -> dict:
        roof = {
            "id": "2090/144",
            "cell": "42.4375_19.2875",
            "lat": 42.43226,
            "lon": 19.27724,
            "tilt": 30.0,
            "aspect": 54.0,
            "kwp": 3.9,
            "gamma_pdc": -0.0035,
            "loss": 0.14,
            "horizon": list(real_data["horizon"]["terrain_36_from_north_cw"]),
        }
        return {**roof, **overrides}

    return make


def _open_meteo_hourly(name: str) -> dict:
    return json.loads((REPO_ROOT / "tests/Fixtures/sources" / name).read_text())["hourly"]


@pytest.fixture(scope="session")
def forecast_hours() -> list[dict]:
    hourly = _open_meteo_hourly("om_forecast.json")
    return [
        {
            "ts": time + ":00Z",
            "ghi": hourly["shortwave_radiation"][i],
            "dni": hourly["direct_normal_irradiance"][i],
            "dhi": hourly["diffuse_radiation"][i],
            "temp": hourly["temperature_2m"][i],
            "wind": hourly["wind_speed_10m"][i],
        }
        for i, time in enumerate(hourly["time"])
    ]


@pytest.fixture(scope="session")
def satellite_hours(forecast_hours) -> list[dict]:
    """Satellite has no temperature or wind; they come from the forecast for the same ts, as in real-data.json."""
    hourly = _open_meteo_hourly("om_satellite.json")
    forecast = {hour["ts"]: hour for hour in forecast_hours}
    hours = []
    for i, time in enumerate(hourly["time"]):
        ghi, dni, dhi = (hourly[key][i] for key in ("shortwave_radiation", "direct_normal_irradiance", "diffuse_radiation"))
        if ghi is None or dni is None or dhi is None:
            continue
        ts = time + ":00Z"
        hours.append({"ts": ts, "ghi": ghi, "dni": dni, "dhi": dhi, "temp": forecast[ts]["temp"], "wind": forecast[ts]["wind"]})
    return hours
