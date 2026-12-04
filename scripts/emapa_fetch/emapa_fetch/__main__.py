"""CLI: fetch one or more eMapa vector layers to local GeoJSON files.

Usage
-----
    cd scripts/emapa_fetch
    uv run python -m emapa_fetch --layer addresses,streets \
        --out ../../storage/app/emapa

Config comes from ``.env.emapa`` at the project root (see
``.env.emapa.example``). ``EMAPA_USER_AGENT`` and ``EMAPA_COOKIE`` are
needed; everything else has sensible defaults.

Behaviour
---------
* ≤ 1 request/second, promised to the site owner;
* per-cell files, so a crash resumes without re-pulling anything;
* 2xx is kept, 429/5xx is retried, 401/403 stops the run and asks for
  a fresh cookie.

This script does **not** write to the DB; downstream code imports
these files later.
"""
from __future__ import annotations

import argparse
import json
import logging
import os
import sys
import time
from dataclasses import dataclass
from pathlib import Path
from typing import Iterable

import httpx
from dotenv import load_dotenv
from tqdm import tqdm

from .mercator import BBox3857, tile_bbox_4326

logger = logging.getLogger("emapa_fetch")

# Confirmed GeoJSON endpoints; add more layers here once their
# URL is confirmed (parcele, objekti rely on PMTiles, handled
# separately in a later version).
VECTOR_LAYERS = ("addresses", "streets")

# Stops the run on a hard refusal: the UA/cookie need a human.
_HARD_FAILURES = {401, 403}


@dataclass(frozen=True)
class FetchConfig:
    base_url: str
    user_agent: str
    cookie: str
    rps: float
    bbox: tuple[float, float, float, float]  # lon_min, lat_min, lon_max, lat_max
    tile_deg: float
    out_dir: Path
    layers: tuple[str, ...]


def _load_config(args: argparse.Namespace) -> FetchConfig:
    load_dotenv(args.env)
    ua = os.environ.get("EMAPA_USER_AGENT")
    cookie = os.environ.get("EMAPA_COOKIE")
    if not ua or not cookie:
        sys.exit(
            "EMAPA_USER_AGENT and EMAPA_COOKIE must be set in "
            f"{args.env}. See .env.emapa.example."
        )
    bbox_str = os.environ.get("EMAPA_BBOX_CG", "18.43,41.85,20.36,43.56")
    bbox = tuple(float(x) for x in bbox_str.split(","))
    if len(bbox) != 4:
        sys.exit(f"EMAPA_BBOX_CG must be 4 comma-separated floats, got {bbox_str!r}")
    return FetchConfig(
        base_url=os.environ.get("EMAPA_BASE", "https://emapa.me").rstrip("/"),
        user_agent=ua,
        cookie=cookie,
        rps=float(os.environ.get("EMAPA_RPS", "1")),
        bbox=bbox,  # type: ignore[arg-type]
        tile_deg=float(os.environ.get("EMAPA_TILE_DEG", "0.05")),
        out_dir=Path(args.out),
        layers=tuple(args.layer.split(",")),
    )


def _layer_dir(cfg: FetchConfig, layer: str) -> Path:
    d = cfg.out_dir / layer
    d.mkdir(parents=True, exist_ok=True)
    return d


class RateLimiter:
    """Sleep so there's at least ``1/rps`` seconds between returns."""

    def __init__(self, rps: float) -> None:
        self._min_gap = 1.0 / rps if rps > 0 else 0.0
        self._last = 0.0

    def wait(self) -> None:
        if self._min_gap <= 0:
            return
        now = time.monotonic()
        gap = now - self._last
        if gap < self._min_gap:
            time.sleep(self._min_gap - gap)
        self._last = time.monotonic()


def _fetch_cell(
    client: httpx.Client,
    layer: str,
    bbox: BBox3857,
    *,
    attempts: int = 3,
) -> httpx.Response:
    """GET one bbox; retry 429/5xx with linear backoff."""
    url = f"/api/vector/{layer}"
    params = {"bbox": bbox.as_query()}
    delay = 1.0
    last: httpx.Response | None = None
    for attempt in range(1, attempts + 1):
        response = client.get(url, params=params)
        last = response
        if response.status_code == 200:
            return response
        if response.status_code in _HARD_FAILURES:
            return response  # caller decides to stop
        if response.status_code in (429, 500, 502, 503, 504):
            retry_after = response.headers.get("retry-after")
            wait = float(retry_after) if (retry_after or "").isdigit() else delay
            logger.warning(
                "layer=%s bbox=%s attempt=%d status=%d, sleeping %.1fs",
                layer, bbox.key(), attempt, response.status_code, wait,
            )
            time.sleep(wait)
            delay *= 3
            continue
        return response
    assert last is not None
    return last


def run(cfg: FetchConfig) -> int:
    headers = {
        "User-Agent": cfg.user_agent,
        "Cookie": cfg.cookie,
        "Accept": "application/json, text/plain, */*",
        "Accept-Language": "en-US,en;q=0.9",
        "Referer": cfg.base_url + "/",
    }
    limiter = RateLimiter(cfg.rps)
    cells: list[BBox3857] = list(tile_bbox_4326(*cfg.bbox, cfg.tile_deg))
    logger.info("Planned %d cells × %d layers", len(cells), len(cfg.layers))

    log_dir = cfg.out_dir / "_log"
    log_dir.mkdir(parents=True, exist_ok=True)
    log_path = log_dir / f"run-{int(time.time())}.ndjson"

    with (
        httpx.Client(
            base_url=cfg.base_url,
            headers=headers,
            http2=True,
            timeout=httpx.Timeout(30.0, connect=10.0),
        ) as client,
        log_path.open("w", encoding="utf-8") as log_fp,
    ):
        for layer in cfg.layers:
            if layer not in VECTOR_LAYERS:
                logger.error(
                    "layer %r is not in VECTOR_LAYERS; parcele/objekti "
                    "require PMTiles support (not implemented yet).",
                    layer,
                )
                return 2
            out_dir = _layer_dir(cfg, layer)
            bar = tqdm(cells, desc=layer, unit="cell")
            for bbox in bar:
                target = out_dir / f"{bbox.key()}.geojson"
                if target.exists() and target.stat().st_size > 2:
                    continue
                limiter.wait()
                started = time.monotonic()
                response = _fetch_cell(client, layer, bbox)
                elapsed = time.monotonic() - started

                record = {
                    "ts": int(time.time()),
                    "layer": layer,
                    "bbox": bbox.as_query(),
                    "status": response.status_code,
                    "bytes": len(response.content),
                    "elapsed_ms": int(elapsed * 1000),
                }
                log_fp.write(json.dumps(record) + "\n")
                log_fp.flush()

                if response.status_code in _HARD_FAILURES:
                    logger.error(
                        "Hard refusal %d for %s. Refresh EMAPA_COOKIE and rerun.",
                        response.status_code, bbox.key(),
                    )
                    return 3
                if response.status_code != 200:
                    logger.warning(
                        "skipping %s: HTTP %d", bbox.key(), response.status_code
                    )
                    continue
                # Keep the server reply as-is; downstream decides how to parse.
                target.write_bytes(response.content)
    logger.info("Wrote log to %s", log_path)
    return 0


def _parse_args(argv: Iterable[str] | None) -> argparse.Namespace:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--layer",
        default=",".join(VECTOR_LAYERS),
        help="comma-separated list, from: " + ", ".join(VECTOR_LAYERS),
    )
    parser.add_argument(
        "--out",
        default=str(Path(__file__).resolve().parents[3] / "storage" / "app" / "emapa"),
        help="output root; per-layer subdirectories are created",
    )
    parser.add_argument(
        "--env",
        default=str(Path(__file__).resolve().parents[3] / ".env.emapa"),
        help=".env file with EMAPA_USER_AGENT and EMAPA_COOKIE",
    )
    parser.add_argument("-v", "--verbose", action="store_true")
    return parser.parse_args(list(argv) if argv is not None else None)


def main(argv: Iterable[str] | None = None) -> int:
    args = _parse_args(argv)
    logging.basicConfig(
        level=logging.INFO if args.verbose else logging.WARNING,
        format="%(asctime)s %(levelname)s %(message)s",
    )
    cfg = _load_config(args)
    return run(cfg)


if __name__ == "__main__":
    raise SystemExit(main())
