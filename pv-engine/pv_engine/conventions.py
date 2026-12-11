"""Azimuth, horizon and time conventions (design spec 4).

- ``aspect`` 0 = south, -90 = east, 90 = west, +-180 = north; pvlib counts azimuth
  clockwise from north, so ``pvlib_az = (aspect + 180) mod 360``.
- The horizon is 36 elevations in degrees, from north clockwise, every 10 degrees.
- ``ts`` is the end of the hour in UTC; the sun is computed for the middle of that
  hour, ``ts - 30 min``.
"""

from collections.abc import Sequence

import numpy as np
import pandas as pd

from pv_engine.schemas import WeatherHourIn

HORIZON_STEP_DEG = 10.0
HORIZON_COMPASS = np.arange(0.0, 360.0 + HORIZON_STEP_DEG, HORIZON_STEP_DEG)
WEATHER_COLUMNS = ["ghi", "dni", "dhi", "temp", "wind"]
HALF_HOUR = pd.Timedelta(minutes=30)


def pvlib_azimuth(aspect_deg: float) -> float:
    """Convert a Voltis aspect (0 = south) to a pvlib azimuth (0 = north, clockwise), in [0, 360)."""
    return (aspect_deg + 180.0) % 360.0


def horizon_elevation(horizon: Sequence[float], azimuth_deg: np.ndarray) -> np.ndarray:
    """Horizon elevation in degrees at each compass azimuth, linear and periodic over 36 points."""
    values = np.asarray(horizon, dtype=float)
    return np.interp(np.asarray(azimuth_deg, dtype=float) % 360.0, HORIZON_COMPASS, np.append(values, values[0]))


def weather_frame(hours: Sequence[WeatherHourIn]) -> pd.DataFrame:
    """Weather hours as a frame with a UTC ``DatetimeIndex`` (end of hour) in input order."""
    index = pd.to_datetime([hour.ts for hour in hours], utc=True)
    data = {column: [float(getattr(hour, column)) for hour in hours] for column in WEATHER_COLUMNS}
    return pd.DataFrame(data, index=index, columns=WEATHER_COLUMNS, dtype=float)


def solar_times(index: pd.DatetimeIndex) -> pd.DatetimeIndex:
    """Middle of each hour that ends at ``index``: the instant the sun position is computed for."""
    return index - HALF_HOUR
