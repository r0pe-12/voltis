"""``POST /simulate``: hourly kWh for every roof from the weather series of its grid cell."""

import pandas as pd

from pv_engine.conventions import weather_frame
from pv_engine.model import roof_hourly_kwh
from pv_engine.schemas import HourKwh, RoofResult, SimulateRequest, SimulateResponse

KWH_DECIMALS = 4


def simulate(request: SimulateRequest) -> SimulateResponse:
    """Results follow ``request.roofs``; a roof whose cell has no series gets ``hours: []``."""
    frames: dict[str, pd.DataFrame] = {}
    results = []
    for roof in request.roofs:
        hours = request.series.get(roof.cell) or []
        if not hours:
            results.append(RoofResult(roof_id=roof.id, hours=[]))
            continue
        if roof.cell not in frames:
            frames[roof.cell] = weather_frame(hours)
        kwh = roof_hourly_kwh(roof, frames[roof.cell], request.model)
        results.append(RoofResult(
            roof_id=roof.id,
            hours=[HourKwh(ts=ts.to_pydatetime(), kwh=round(float(value), KWH_DECIMALS)) for ts, value in kwh.items()],
        ))
    return SimulateResponse(results=results)
