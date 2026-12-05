import json
from pathlib import Path

import pandas as pd
import pytest

from pv_engine import validate as validate_module
from pv_engine.schemas import ValidateRequest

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


def test_validate_explains_non_positive_pvgis_yield(client):
    payload = json.loads((FIXTURES / "validate_podgorica_center.json").read_text())
    response = client.post("/validate", json={**payload, "pvgis_kwh_year": 0})
    assert response.json() == {"detail": "pvgis_kwh_year must be greater than 0"}


@pytest.mark.parametrize(("fixture", "measured_pct"), [
    ("validate_roof_2090_144.json", 5.5),   # plan, measured 2026-12-04 with pvlib 0.16.1
    ("validate_podgorica_center.json", 4.0),
])
def test_validate_matches_measured_difference(client, fixture, measured_pct):
    body = client.post("/validate", json=json.loads((FIXTURES / fixture).read_text())).json()
    assert body["diff_pct"] == pytest.approx(measured_pct, abs=0.5)
    assert body["engine_kwh_year"] == round(body["engine_kwh_year"], 1)
    assert body["diff_pct"] == round(body["diff_pct"], 2)


def test_validate_spec_example_sign_and_rounding(monkeypatch):
    payload = json.loads((FIXTURES / "validate_podgorica_center.json").read_text())
    request = ValidateRequest.model_validate({**payload, "tmy": payload["tmy"][:2], "pvgis_kwh_year": 1402})
    monkeypatch.setattr(validate_module, "roof_hourly_kwh", lambda roof, weather, model: pd.Series([1000.04, 394.98]))
    result = validate_module.validate(request)
    assert (result.engine_kwh_year, result.pvgis_kwh_year, result.diff_pct) == (1395.0, 1402.0, -0.5)
