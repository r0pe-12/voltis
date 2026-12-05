import json
from datetime import UTC, datetime, timedelta
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pydantic import ValidationError

from pv_engine.main import app
from pv_engine.schemas import RoofIn, SimulateRequest, WeatherHourIn

FIXTURE = Path(__file__).parent / "fixtures" / "simulate_request.json"

client = TestClient(app)


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_rejects_horizon_with_35_values():
    payload = json.loads(FIXTURE.read_text())
    payload["roofs"][0]["horizon"] = payload["roofs"][0]["horizon"][:35]
    response = client.post("/simulate", json=payload)
    assert response.status_code == 422
    assert [error["loc"] for error in response.json()["detail"]] == [["body", "roofs", 0, "horizon"]]


def test_accepts_simulate_fixture_shape():
    request = SimulateRequest.model_validate_json(FIXTURE.read_text())
    [roof] = request.roofs
    assert (roof.id, roof.cell, roof.tilt, roof.aspect, roof.kwp) == ("2090/144", "42.4375_19.2875", 30.0, 54.0, 3.9)
    assert list(request.series) == [roof.cell]
    hours = request.series[roof.cell]
    assert len(hours) == 48
    assert all(hour.ts.utcoffset() == timedelta(0) for hour in hours)


def test_weather_hour_normalizes_offset_to_utc():
    hour = WeatherHourIn.model_validate(
        {"ts": "2026-12-04T12:00:00+01:00", "ghi": 1, "dni": 1, "dhi": 1, "temp": 1, "wind": 1}
    )
    assert hour.ts == datetime(2026, 12, 4, 11, tzinfo=UTC)
    assert hour.ts.utcoffset() == timedelta(0)


@pytest.mark.parametrize("aspect", [-180.0, 180.0])
def test_roof_accepts_aspect_of_north_from_both_sides(aspect):
    roof = json.loads(FIXTURE.read_text())["roofs"][0]
    assert RoofIn.model_validate({**roof, "aspect": aspect}).aspect == aspect


@pytest.mark.parametrize("aspect", [-180.01, 180.01])
def test_roof_rejects_aspect_beyond_north(aspect):
    roof = json.loads(FIXTURE.read_text())["roofs"][0]
    with pytest.raises(ValidationError):
        RoofIn.model_validate({**roof, "aspect": aspect})
