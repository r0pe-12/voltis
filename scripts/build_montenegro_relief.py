# /// script
# requires-python = ">=3.11"
# dependencies = ["numpy>=2", "scipy>=1.13", "pillow>=11"]
# ///
"""Bakes the relief of chapter 7 of the landing (docs/design/MOTION.md §2.4).

Sources (both free, with attribution; see docs/design/ASSETS.md §3):

- Copernicus DEM GLO-30 (30 m), AWS open data bucket ``copernicus-dem-30m``,
  1 × 1 degree COGs N41–N43 × E017–E021, and their water body masks
  (``AUXFILES/*_WBM.tif``: ocean, lake, river) for the sea and the lakes.
- ESA WorldCover 10 m 2021 v200 (CC BY 4.0), AWS open data bucket
  ``esa-worldcover``, 3 × 3 degree tiles N39/N42 × E015/E018/E021.

Both are warped (gdalwarp) onto the scene's frame: Web Mercator, the square
of the z 9 tiles x 281–285, y 186–190 that ``lib/terrain.ts`` maps to 100
scene units. The script then bakes, in final display colours:

- ``montenegro-relief-{8192,4096}.webp``: land cover colours, lit by the
  scene's low warm sun from the sea (Lambert + cast shadows from the full
  30 m model), blue sky light with ambient occlusion, sea, lakes and rivers
  from the water body mask, Montenegro bright and the land around it dark,
  fading into the night ground far from the middle.
- ``montenegro-heights-{2048,1024}.webp``: terrarium heights (1 m steps,
  lightly smoothed, water flat) for the mesh.

Run once, with the downloads in a folder outside the repository::

    uv run scripts/build_montenegro_relief.py --raw /tmp/voltis-dem/raw

``--raw`` must hold the DEM tiles (``Copernicus_DSM_COG_10_*_DEM.tif``),
``wbm/Copernicus_DSM_COG_10_*_WBM.tif`` and
``worldcover/ESA_WorldCover_10m_2021_v200_*_Map.tif``; ``--download``
fetches them first. Needs ``gdalbuildvrt`` and ``gdalwarp`` on the PATH.
"""

from __future__ import annotations

import argparse
import json
import math
import subprocess
import urllib.error
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public/landing/terrain"
BORDER = ROOT / "docs/design/data/montenegro-border.geojson"

# The frame of lib/terrain.ts: z 9 tiles x 281–285, y 186–190.
EARTH_HALF = 20037508.342789244
TILE_M = 2 * EARTH_HALF / 2**9
X_MIN = -EARTH_HALF + 281 * TILE_M
X_MAX = X_MIN + 5 * TILE_M
Y_MAX = EARTH_HALF - 186 * TILE_M
Y_MIN = Y_MAX - 5 * TILE_M
WORLD_UNITS = 100

DEM_URL = "https://copernicus-dem-30m.s3.amazonaws.com/{n}/{n}.tif"
WBM_URL = "https://copernicus-dem-30m.s3.amazonaws.com/{n}/AUXFILES/{w}.tif"
WC_URL = (
    "https://esa-worldcover.s3.eu-central-1.amazonaws.com/v200/2021/map/"
    "ESA_WorldCover_10m_2021_v200_{t}_Map.tif"
)

# The scene's sun (montenegro-canvas.tsx): from the west-south-west, low.
SUN = np.array([-84.0, 30.0, 44.0])  # east, up, south
SUN_ELEVATION_DEG = 21.0  # a little higher than the light, so valleys read
SHADE_EXAGGERATION = 2.2

# Land cover colours (sRGB), by WorldCover class.
COVER = {
    10: "#46684F",  # tree cover
    20: "#6E7656",  # shrubland
    30: "#8E8D68",  # grassland
    40: "#9A9262",  # cropland
    50: "#A08F82",  # built-up
    60: "#D2C9B6",  # bare / sparse vegetation (karst, rock)
    70: "#F4F0E8",  # snow and ice
    80: "#0C2150",  # water (replaced below)
    90: "#4D6B5E",  # herbaceous wetland
    95: "#3E5A4C",  # mangroves
    100: "#A9A68F",  # moss and lichen
}
SEA = "#0B1F4B"
SEA_DEEP = "#081638"
LAKE = "#0B1E45"
NIGHT = "#060B15"
SUN_COLOUR = "#FFC27A"
SKY_COLOUR = "#6C8FD6"



def hex_linear(value: str) -> np.ndarray:
    rgb = np.array([int(value[i : i + 2], 16) for i in (1, 3, 5)]) / 255.0
    return np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)


def to_srgb8(linear: np.ndarray) -> np.ndarray:
    c = np.clip(linear, 0.0, 1.0)
    s = np.where(c <= 0.0031308, c * 12.92, 1.055 * c ** (1 / 2.4) - 0.055)
    return np.round(s * 255).astype(np.uint8)


def download(raw: Path) -> None:
    (raw / "worldcover").mkdir(parents=True, exist_ok=True)
    names = [
        f"Copernicus_DSM_COG_10_N{lat}_00_E{lon:03d}_00_DEM"
        for lat in (41, 42, 43)
        for lon in (17, 18, 19, 20, 21)
    ]
    (raw / "wbm").mkdir(exist_ok=True)
    jobs = [(DEM_URL.format(n=n), raw / f"{n}.tif") for n in names]
    jobs += [(WBM_URL.format(n=n, w=n.replace("_DEM", "_WBM")), raw / "wbm" / f"{n.replace('_DEM', '_WBM')}.tif") for n in names]
    jobs += [
        (WC_URL.format(t=t), raw / "worldcover" / Path(WC_URL.format(t=t)).name)
        for t in ("N39E015", "N39E018", "N39E021", "N42E015", "N42E018", "N42E021")
    ]

    for url, path in jobs:
        if path.exists():
            continue
        try:
            urllib.request.urlretrieve(url, path)
        except urllib.error.HTTPError as error:
            # Open sea has no DEM tile (N41 E018); it is filled with 0 m.
            print(f"skip {url}: {error.code}")


def warp(sources: list[Path], size: int, resampling: str, out: Path, kind: str, nodata: int = 0) -> np.ndarray:
    vrt = out.with_suffix(".vrt")
    # Where no tile exists the mosaic holds `nodata` (0 m for the DEM; 255,
    # "open sea", for the water mask).
    subprocess.run(
        ["gdalbuildvrt", "-q", "-overwrite", "-vrtnodata", str(nodata), str(vrt), *map(str, sources)],
        check=True,
    )
    subprocess.run(
        [
            "gdalwarp", "-q", "-overwrite", "-t_srs", "EPSG:3857",
            "-te", str(X_MIN), str(Y_MIN), str(X_MAX), str(Y_MAX),
            "-ts", str(size), str(size), "-r", resampling,
            "-ot", kind, "-dstnodata", str(nodata), "-of", "ENVI",
            "-wm", "2048", "-multi", "-wo", "NUM_THREADS=ALL_CPUS",
            str(vrt), str(out),
        ],
        check=True,
    )
    dtype = np.float32 if kind == "Float32" else np.uint8

    return np.fromfile(out, dtype=dtype).reshape(size, size)


def lng_lat_pixel(lng: float, lat: float, size: int) -> tuple[float, float]:
    x = math.radians(lng) * 6378137.0
    y = math.log(math.tan(math.pi / 4 + math.radians(lat) / 2)) * 6378137.0

    return (x - X_MIN) / (X_MAX - X_MIN) * size, (Y_MAX - y) / (Y_MAX - Y_MIN) * size


def border_mask(size: int) -> np.ndarray:
    geometry = json.loads(BORDER.read_text())["features"][0]["geometry"]
    ring = geometry["coordinates"][0][0] if geometry["type"] == "MultiPolygon" else geometry["coordinates"][0]
    image = Image.new("L", (size, size), 0)
    ImageDraw.Draw(image).polygon([lng_lat_pixel(lng, lat, size) for lng, lat in ring], fill=255)

    return np.asarray(image, dtype=np.float32) / 255.0


def ground_metres_per_pixel(size: int) -> np.ndarray:
    """Ground size of a pixel by row (Mercator shrinks with latitude)."""
    rows = Y_MAX - (np.arange(size) + 0.5) / size * (Y_MAX - Y_MIN)
    lat = 2 * np.arctan(np.exp(rows / 6378137.0)) - np.pi / 2

    return (X_MAX - X_MIN) / size * np.cos(lat)


def cast_shadow(height: np.ndarray, metres: np.ndarray, sun: np.ndarray, reach_px: int) -> np.ndarray:
    """1 in light, 0 in the shadow of a ridge towards the sun (soft edge)."""
    dx, dy = sun[0], sun[2]  # towards the sun: east and south in the image
    flat = math.hypot(dx, dy)
    dx, dy = dx / flat, dy / flat
    rise = sun[1] / flat  # metres up per metre towards the sun
    lead = np.full_like(height, -1e9)
    step = 1.0
    distance = 0.0

    while distance < reach_px:
        distance += step
        shifted = ndimage.shift(height, (-dy * distance, -dx * distance), order=1, mode="nearest", prefilter=False)
        lead = np.maximum(lead, shifted - distance * metres[:, None] * rise)
        step = 1.0 if distance < 24 else 2.0 if distance < 96 else 4.0

    # How far the horizon rises over the pixel, in metres: soft over 25 m.
    return np.clip(1.0 - (lead - height) / 25.0, 0.0, 1.0)


def bake(dem: np.ndarray, cover: np.ndarray, water_mask: np.ndarray, inside: np.ndarray, size: int) -> tuple[np.ndarray, np.ndarray]:
    metres = ground_metres_per_pixel(size)

    # Water from the DEM's own water body mask: 1 ocean, 2 lake, 3 river;
    # 255 where no tile exists (open sea).
    sea = (water_mask == 1) | (water_mask == 255)
    lake = water_mask == 2
    river = water_mask == 3

    ground = np.where(sea, 0.0, dem).astype(np.float32)
    # Lakes flat at their median level.
    lake_labels, count = ndimage.label(lake)
    if count:
        levels = ndimage.median(dem, lake_labels, range(1, count + 1))
        ground = np.where(lake, np.asarray([0, *levels], dtype=np.float32)[lake_labels], ground)

    smooth = ndimage.gaussian_filter(ground, 0.8)
    gy, gx = np.gradient(smooth * SHADE_EXAGGERATION)
    gx /= metres[:, None]
    gy /= metres[:, None]
    normal = np.stack([-gx, np.ones_like(gx), gy], axis=-1)  # east, up, south
    normal /= np.linalg.norm(normal, axis=-1, keepdims=True)

    sun = SUN / np.linalg.norm(SUN)
    flat = math.hypot(sun[0], sun[2])
    elevation = math.radians(SUN_ELEVATION_DEG)
    sun = np.array([sun[0] / flat * math.cos(elevation), math.sin(elevation), sun[2] / flat * math.cos(elevation)])
    lambert = np.clip(normal @ sun, 0.0, 1.0)

    # Shadows on a half grid (enough for their soft edge), then back up.
    half = size // 2
    small = ndimage.zoom(smooth * SHADE_EXAGGERATION, 0.5, order=1)
    shadow = cast_shadow(small, metres[::2] * 1.0, sun, reach_px=int(half * 0.07))
    shadow = ndimage.zoom(ndimage.gaussian_filter(shadow, 0.6), 2, order=1)[:size, :size]

    # Ambient occlusion: how far a pixel sits under its surroundings.
    occlusion = np.ones_like(ground)
    for sigma, weight in ((size / 1024, 0.35), (size / 256, 0.35), (size / 96, 0.3)):
        below = ndimage.gaussian_filter(ground, sigma) - ground
        occlusion -= weight * np.clip(below / 220.0, 0.0, 0.9)
    occlusion = np.clip(occlusion, 0.25, 1.0)
    sky = (0.55 + 0.45 * normal[..., 1]) * occlusion

    # Land cover colours, softened so single 10 m pixels do not sparkle.
    albedo = np.zeros((size, size, 3), dtype=np.float32)
    for value, colour in COVER.items():
        albedo[cover == value] = hex_linear(colour)
    albedo[cover == 0] = hex_linear(COVER[30])
    for channel in range(3):
        albedo[..., channel] = ndimage.gaussian_filter(albedo[..., channel], size / 8192 * 0.9)
    # High ground pales towards stone and snow.
    alpine = np.clip((ground - 1500.0) / 900.0, 0.0, 1.0)[..., None]
    albedo = albedo * (1 - 0.55 * alpine) + hex_linear("#E6E1D6") * 0.55 * alpine

    light = (
        hex_linear(SUN_COLOUR) * (2.75 * lambert * shadow)[..., None]
        + hex_linear(SKY_COLOUR) * (0.46 * sky)[..., None]
    )
    land = albedo * light

    # The land around Montenegro: same relief, dark and blue.
    soft_inside = ndimage.gaussian_filter(inside, size / 4096 * 1.2)[..., None]
    grey = land.mean(axis=-1, keepdims=True)
    outside = (0.6 * grey + 0.4 * land) * 0.15 + hex_linear("#0B1630") * 0.7
    colour = land * soft_inside + outside * (1 - soft_inside)

    # Sea: deep blue, a little lighter along the coast; lakes darker.
    coast = ndimage.distance_transform_edt(sea) * metres[:, None] / 1000.0
    shallow = np.exp(-coast / 6.0)[..., None]
    sea_colour = hex_linear(SEA_DEEP) * (1 - shallow) + hex_linear(SEA) * shallow
    lake_colour = hex_linear(LAKE) * (0.9 + 0.25 * lambert[..., None] * shadow[..., None])
    colour = np.where(river[..., None], lake_colour * (0.55 + 0.45 * soft_inside), colour)
    colour = np.where(sea[..., None], sea_colour, colour)
    colour = np.where(lake[..., None], lake_colour * (0.45 + 0.55 * soft_inside) + hex_linear("#071330") * (1 - soft_inside) * 0.4, colour)

    # Far from the middle everything fades into the night ground (34 → 49 u).
    axis = (np.arange(size) + 0.5) / size * WORLD_UNITS - WORLD_UNITS / 2
    radius = np.hypot(axis[None, :], axis[:, None])
    fade = np.clip((radius - 34.0) / 15.0, 0.0, 1.0)[..., None]
    colour = colour * (1 - fade) + hex_linear(NIGHT) * fade

    return to_srgb8(colour), ground


def terrarium(height: np.ndarray) -> np.ndarray:
    value = np.round(np.clip(height, -500, 9000)).astype(np.int32) + 32768

    return np.stack([value >> 8, value & 255, np.zeros_like(value)], axis=-1).astype(np.uint8)


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--raw", type=Path, required=True)
    parser.add_argument("--download", action="store_true")
    parser.add_argument("--size", type=int, default=8192)
    args = parser.parse_args()
    raw: Path = args.raw

    if args.download:
        download(raw)

    work = raw.parent / "work"
    work.mkdir(exist_ok=True)
    size = args.size
    dem = warp(sorted(raw.glob("Copernicus_DSM_COG_10_*_DEM.tif")), size, "cubic", work / "dem.bin", "Float32")
    cover = warp(sorted((raw / "worldcover").glob("ESA_WorldCover_*_Map.tif")), size, "mode", work / "cover.bin", "Byte")
    water_mask = warp(sorted((raw / "wbm").glob("Copernicus_DSM_COG_10_*_WBM.tif")), size, "mode", work / "wbm.bin", "Byte", nodata=255)
    inside = border_mask(size)
    image, ground = bake(dem, cover, water_mask, inside, size)

    OUT.mkdir(parents=True, exist_ok=True)
    relief = Image.fromarray(image)
    relief.save(OUT / f"montenegro-relief-{size}.webp", quality=90, method=6)
    # The phone's half: it is drawn at most ~600 px wide, q80 looks the same.
    relief.resize((size // 2, size // 2), Image.Resampling.LANCZOS).save(
        OUT / f"montenegro-relief-{size // 2}.webp", quality=80, method=6
    )

    # The mesh: heights a little smoothed so its silhouette has no spikes.
    for width in (2048, 1024):
        sigma = size / width * 0.6
        heights = ndimage.zoom(ndimage.gaussian_filter(ground, sigma), width / size, order=1)
        # Lossless WebP: the same pixels as a PNG, about 30 % smaller.
        Image.fromarray(terrarium(heights)).save(
            OUT / f"montenegro-heights-{width}.webp", lossless=True, quality=100, method=6, exact=True
        )

    for path in sorted(OUT.glob("montenegro-*")):
        print(f"{path.name}: {path.stat().st_size / 1e6:.2f} MB")


if __name__ == "__main__":
    main()
