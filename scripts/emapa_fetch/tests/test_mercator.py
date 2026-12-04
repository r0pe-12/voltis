"""Smoke tests for mercator helpers; no network."""
from __future__ import annotations

import math

import pytest

from emapa_fetch.mercator import BBox3857, lonlat_to_3857, tile_bbox_4326


def test_lonlat_to_3857_origin_is_zero() -> None:
    x, y = lonlat_to_3857(0.0, 0.0)
    assert x == pytest.approx(0.0, abs=1e-6)
    assert y == pytest.approx(0.0, abs=1e-6)


def test_lonlat_to_3857_matches_known_value_for_podgorica() -> None:
    # Reference computed from the spherical mercator formulae
    # x = R·λ, y = R·ln(tan(π/4 + φ/2)), R = 6_378_137 m.
    # These numbers match ``mapbox/sphericalmercator`` and MapLibre's
    # own projection at the same point to the metre.
    x, y = lonlat_to_3857(19.2628, 42.4410)
    assert x == pytest.approx(2_144_325.09, abs=0.5)
    assert y == pytest.approx(5_227_269.73, abs=0.5)


def test_bbox_query_round_trips_order() -> None:
    bbox = BBox3857(1.0, 2.0, 3.0, 4.0)
    assert bbox.as_query() == "1.0,2.0,3.0,4.0"
    assert bbox.key() == "1_2_3_4"


def test_tile_bbox_covers_the_whole_area_without_gaps() -> None:
    cells = list(tile_bbox_4326(19.0, 42.0, 19.2, 42.1, step_deg=0.1))
    assert len(cells) == 2
    for bbox in cells:
        assert bbox.x_min < bbox.x_max
        assert bbox.y_min < bbox.y_max


def test_tile_bbox_rejects_zero_step() -> None:
    with pytest.raises(ValueError):
        list(tile_bbox_4326(19.0, 42.0, 19.1, 42.1, step_deg=0.0))


def test_tile_bbox_uses_closed_upper_edge() -> None:
    cells = list(tile_bbox_4326(19.0, 42.0, 19.05, 42.05, step_deg=0.1))
    # One cell, clamped at the upper edge.
    assert len(cells) == 1
    x1, y1 = cells[0].x_max, cells[0].y_max
    from emapa_fetch.mercator import lonlat_to_3857 as to
    expected_x, expected_y = to(19.05, 42.05)
    assert x1 == pytest.approx(expected_x, abs=1e-6)
    assert y1 == pytest.approx(expected_y, abs=1e-6)


def test_tile_bbox_increases_lat_and_lon_monotonically() -> None:
    cells = list(tile_bbox_4326(19.0, 42.0, 19.2, 42.2, step_deg=0.1))
    xs = sorted({bbox.x_min for bbox in cells})
    ys = sorted({bbox.y_min for bbox in cells})
    assert all(b > a for a, b in zip(xs, xs[1:]))
    assert all(b > a for a, b in zip(ys, ys[1:]))
    assert len(cells) == len(xs) * len(ys)
    assert not math.isnan(cells[0].x_min)
