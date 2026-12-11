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


def test_horizon_is_read_at_the_sun_azimuth(showcase_roof, make_hour, model_params):
    # sun at 07:30 UTC is at azimuth ≈ 137°: a hill at 130–140° blocks the beam, the mirrored hill at 220–230° does not
    southeast_hill = [0.0] * 36
    southeast_hill[13] = southeast_hill[14] = 60.0
    southwest_hill = [0.0] * 36
    southwest_hill[22] = southwest_hill[23] = 60.0
    east = showcase_roof(aspect=-90.0)
    no_beam = run({**east, "horizon": FLAT}, [make_hour(MORNING, 100, 0, 40)], model_params).iloc[0]
    assert run({**east, "horizon": southeast_hill}, [make_hour(MORNING, 100, 400, 40)], model_params).iloc[0] == pytest.approx(no_beam, abs=1e-9)
    assert run({**east, "horizon": southwest_hill}, [make_hour(MORNING, 100, 400, 40)], model_params).iloc[0] == pytest.approx(0.854, abs=0.002)


def test_result_is_never_negative(showcase_roof, make_hour, model_params):
    # an extreme (schema-valid) temperature coefficient would make P_dc negative without the clip
    roof = showcase_roof(aspect=0.0, horizon=FLAT, gamma_pdc=-0.05)
    assert run(roof, [make_hour(NOON, 400, 600, 100, temp=40.0, wind=0.0)], model_params).iloc[0] == 0.0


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
    assert run({**south, "kwp": 7.8}, hot, model_params).iloc[0] == pytest.approx(2 * base, rel=1e-9)
    assert run({**south, "tilt": 0.0}, hot, model_params).iloc[0] == pytest.approx(1.129, abs=0.002)  # pvlib 0.16.1, 2026-12-05
    assert run({**south, "tilt": 60.0}, hot, model_params).iloc[0] == pytest.approx(2.106, abs=0.002)


def test_matches_design_hourly_values(showcase_roof, forecast_hours, model_params, real_data):
    # real-data.json monitoring was computed with aspect 54.4 (ridge 144.4°); the roof uses 54.0, max diff ≈ 0.0074 kWh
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
