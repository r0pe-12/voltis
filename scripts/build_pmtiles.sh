#!/usr/bin/env bash
#
# Builds public/tiles/buildings.pmtiles from the Overture buildings in the
# database (run after scripts/load_buildings.sh, and again once PVGIS works):
# voltis:export-building-tiles writes one GeoJSON feature per building
# (id, render_height, height_known, potential) and tippecanoe turns them into
# the single layer "buildings", zoom 14-16. The .pmtiles file stays out of git.
#
# Usage: scripts/build_pmtiles.sh

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

features=storage/app/overture/buildings-tiles.geojsonseq

if ! command -v tippecanoe >/dev/null 2>&1; then
    echo "tippecanoe nije instaliran (macOS: brew install tippecanoe)." >&2
    exit 1
fi

mkdir -p storage/app/overture public/tiles

php artisan voltis:export-building-tiles "$features"

tippecanoe -o public/tiles/buildings.pmtiles -l buildings -Z14 -z16 \
    --drop-densest-as-needed --extend-zooms-if-still-dropping --read-parallel --force \
    "$features"

ls -lh public/tiles/buildings.pmtiles
