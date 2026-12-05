"""Request and response schemas of the pv-engine HTTP API (design spec 6.4).

Conventions (design spec 4): aspect 0 = south, -90 = east, 90 = west, +-180 = north;
the horizon is 36 elevations in degrees from north, clockwise, every 10 degrees;
``ts`` is the end of the hour in UTC (Open-Meteo convention).
"""

from datetime import UTC, datetime
from typing import Annotated

from pydantic import AfterValidator, AwareDatetime, BaseModel, Field


def _to_utc(value: datetime) -> datetime:
    return value.astimezone(UTC)


UtcDatetime = Annotated[AwareDatetime, AfterValidator(_to_utc)]
"""A datetime with any UTC offset, normalized to UTC; a datetime without an offset is rejected."""


class ModelParams(BaseModel):
    """Model parameters from the ``parameters`` table; pv-engine has no constants of its own."""

    albedo: float = Field(ge=0, le=1)
    faiman_u0: float = Field(gt=0)
    faiman_u1: float = Field(ge=0)


class RoofIn(BaseModel):
    id: str
    cell: str
    lat: float
    lon: float
    tilt: float = Field(ge=0, le=90)
    aspect: float = Field(ge=-180, le=180)
    kwp: float = Field(gt=0)
    gamma_pdc: float
    loss: float = Field(ge=0, le=1)
    horizon: list[float] = Field(min_length=36, max_length=36)


class WeatherHourIn(BaseModel):
    ts: UtcDatetime
    ghi: float = Field(ge=0)
    dni: float = Field(ge=0)
    dhi: float = Field(ge=0)
    temp: float
    wind: float = Field(ge=0)


class SimulateRequest(BaseModel):
    """``series`` maps a grid cell (``RoofIn.cell``) to the weather hours of that cell."""

    model: ModelParams
    roofs: list[RoofIn]
    series: dict[str, list[WeatherHourIn]]


class HourKwh(BaseModel):
    ts: datetime
    kwh: float


class RoofResult(BaseModel):
    roof_id: str
    hours: list[HourKwh]


class SimulateResponse(BaseModel):
    results: list[RoofResult]


class ValidateRequest(BaseModel):
    """``tmy`` is a PVGIS typical meteorological year; ``pvgis_kwh_year`` is the PVGIS PVcalc yield."""

    model: ModelParams
    roof: RoofIn
    tmy: list[WeatherHourIn]
    pvgis_kwh_year: float


class ValidateResponse(BaseModel):
    engine_kwh_year: float
    pvgis_kwh_year: float
    diff_pct: float
