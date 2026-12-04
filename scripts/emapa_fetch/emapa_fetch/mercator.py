"""EPSG:4326 ↔ EPSG:3857 conversions and a bbox tiler.

eMapa's /api/vector endpoints take bbox in EPSG:3857 metres,
same as web-mercator tile math:

    x = R · λ         (λ in radians)
    y = R · ln(tan(π/4 + φ/2))   (φ in radians)

with R = 6_378_137 m. These helpers stay deliberately small and
dependency-free so they can be unit-tested without hitting the net.
"""
from __future__ import annotations

import math
from dataclasses import dataclass
from typing import Iterator

R = 6_378_137.0


def lonlat_to_3857(lon: float, lat: float) -> tuple[float, float]:
    """Return (x, y) in EPSG:3857 metres for a WGS-84 point."""
    x = R * math.radians(lon)
    y = R * math.log(math.tan(math.pi / 4 + math.radians(lat) / 2))
    return x, y


@dataclass(frozen=True)
class BBox3857:
    """Axis-aligned bbox in EPSG:3857 metres.

    ``x_min, y_min, x_max, y_max`` match eMapa's `bbox=` query string
    order (min-x, min-y, max-x, max-y).
    """

    x_min: float
    y_min: float
    x_max: float
    y_max: float

    def as_query(self) -> str:
        return f"{self.x_min},{self.y_min},{self.x_max},{self.y_max}"

    def key(self) -> str:
        """Short, stable filename-safe id for this bbox."""
        return (
            f"{int(self.x_min)}_{int(self.y_min)}"
            f"_{int(self.x_max)}_{int(self.y_max)}"
        )


def tile_bbox_4326(
    lon_min: float,
    lat_min: float,
    lon_max: float,
    lat_max: float,
    step_deg: float,
) -> Iterator[BBox3857]:
    """Walk the bbox as a grid of ~``step_deg`` tiles and yield 3857 bboxes.

    The grid is cut in EPSG:4326 for simplicity (equal lon/lat steps),
    then each cell is projected into 3857 metres. That is coarser near
    the poles than a strict 3857 grid, but fine for Crna Gora.
    """
    if step_deg <= 0:
        raise ValueError("step_deg must be positive")
    lat = lat_min
    while lat < lat_max:
        lat_next = min(lat + step_deg, lat_max)
        lon = lon_min
        while lon < lon_max:
            lon_next = min(lon + step_deg, lon_max)
            x0, y0 = lonlat_to_3857(lon, lat)
            x1, y1 = lonlat_to_3857(lon_next, lat_next)
            yield BBox3857(x0, y0, x1, y1)
            lon = lon_next
        lat = lat_next
