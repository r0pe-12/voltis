"""``POST /validate``: annual engine yield over a PVGIS TMY compared with the PVGIS PVcalc yield (SPEC 6.4)."""

from pv_engine.conventions import weather_frame
from pv_engine.model import roof_hourly_kwh
from pv_engine.schemas import ValidateRequest, ValidateResponse


class InvalidPvgisYield(ValueError):
    """``pvgis_kwh_year`` must be greater than 0; the difference is relative to it."""


def validate(request: ValidateRequest) -> ValidateResponse:
    """``diff_pct`` is negative when the engine yields less than PVGIS (1395 vs 1402 gives -0.5)."""
    pvgis = request.pvgis_kwh_year
    if pvgis <= 0:
        raise InvalidPvgisYield("pvgis_kwh_year must be greater than 0")
    engine = round(float(roof_hourly_kwh(request.roof, weather_frame(request.tmy), request.model).sum()), 1)
    return ValidateResponse(
        engine_kwh_year=engine,
        pvgis_kwh_year=pvgis,
        diff_pct=round((engine - pvgis) / pvgis * 100, 2),
    )
