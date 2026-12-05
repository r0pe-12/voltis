"""Hourly production of one roof for one weather series (SPEC 6.4).

The model has no constants of its own: albedo and the Faiman coefficients come
from ``ModelParams`` and ``gamma_pdc`` and ``loss`` from the roof.

1. Sun position for the middle of the hour (``ts - 30 min``).
2. ``DNI = 0`` when the sun is below the roof's combined horizon.
3. Plane-of-array irradiance, isotropic sky, ground reflection with ``albedo``.
4. Cell temperature, Faiman.
5. PVWatts ``P_dc = G_poa / 1000 * P_dc0 * (1 + gamma * (T_cell - 25))``.
6. ``P = P_dc * (1 - loss)``; one hour, so W -> kWh is ``/ 1000``.
"""

import numpy as np
import pandas as pd
import pvlib

from pv_engine.conventions import horizon_elevation, pvlib_azimuth, solar_times
from pv_engine.schemas import ModelParams, RoofIn

WATTS_PER_KW = 1000.0


def roof_hourly_kwh(roof: RoofIn, weather: pd.DataFrame, model: ModelParams) -> pd.Series:
    """kWh produced in each hour that ends at ``weather.index``; never negative."""
    if weather.empty:
        return pd.Series([], index=weather.index, dtype=float)

    sun = pvlib.solarposition.get_solarposition(solar_times(weather.index), roof.lat, roof.lon)
    sun_elevation = sun["apparent_elevation"].to_numpy()
    sun_azimuth = sun["azimuth"].to_numpy()
    sun_zenith = sun["apparent_zenith"].to_numpy()

    ghi = weather["ghi"].to_numpy(dtype=float)
    dhi = weather["dhi"].to_numpy(dtype=float)
    dni = np.where(sun_elevation < horizon_elevation(roof.horizon, sun_azimuth), 0.0, weather["dni"].to_numpy(dtype=float))

    poa = pvlib.irradiance.get_total_irradiance(
        roof.tilt,
        pvlib_azimuth(roof.aspect),
        sun_zenith,
        sun_azimuth,
        dni,
        ghi,
        dhi,
        albedo=model.albedo,
        model="isotropic",
    )["poa_global"]
    poa = np.asarray(poa, dtype=float)

    t_cell = pvlib.temperature.faiman(
        poa,
        weather["temp"].to_numpy(dtype=float),
        weather["wind"].to_numpy(dtype=float),
        model.faiman_u0,
        model.faiman_u1,
    )
    p_dc = pvlib.pvsystem.pvwatts_dc(poa, np.asarray(t_cell, dtype=float), roof.kwp * WATTS_PER_KW, roof.gamma_pdc)
    p_ac = np.maximum(np.asarray(p_dc, dtype=float) * (1.0 - roof.loss), 0.0)
    return pd.Series(p_ac / WATTS_PER_KW, index=weather.index, dtype=float)
