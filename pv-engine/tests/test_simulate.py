import json
from datetime import datetime
from pathlib import Path

from pv_engine.conventions import weather_frame
from pv_engine.model import roof_hourly_kwh
from pv_engine.schemas import ModelParams, RoofIn, WeatherHourIn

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


def test_each_roof_uses_its_own_cell_and_request_model(client, showcase_roof, forecast_hours, model_params):
    other_cell = "42.4625_19.2625"
    model = {**model_params, "albedo": 0.5, "faiman_u0": 50.0}
    series = {CELL: forecast_hours[24:48][::-1], other_cell: forecast_hours[48:72]}  # first cell out of order
    roofs = [showcase_roof(id="empty", cell="42.5_19.0"), showcase_roof(id="a"), showcase_roof(id="b", cell=other_cell)]
    response = client.post("/simulate", json={"model": model, "roofs": roofs, "series": series})
    assert response.status_code == 200
    results = response.json()["results"]
    assert [r["roof_id"] for r in results] == ["empty", "a", "b"]
    assert results[0]["hours"] == []
    for roof, result in zip(roofs[1:], results[1:]):
        hours = series[roof["cell"]]
        frame = weather_frame([WeatherHourIn.model_validate(h) for h in hours])
        expected = roof_hourly_kwh(RoofIn.model_validate(roof), frame, ModelParams.model_validate(model))
        assert [datetime.fromisoformat(h["ts"]) for h in result["hours"]] == [datetime.fromisoformat(h["ts"]) for h in hours]
        assert [h["kwh"] for h in result["hours"]] == [round(float(v), 4) for v in expected]
        assert sum(h["kwh"] for h in result["hours"]) > 0
