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
