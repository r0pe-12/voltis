#!/usr/bin/env bash
#
# Imports Overture buildings into the buildings table:
#   1. DuckDB snapshots the Overture buildings of the import boxes
#      (App\Support\ImportBbox::boxes(), i.e. IMPORT_BBOX) into
#      storage/app/overture/buildings-<release>-<key>.parquet, once: an existing
#      snapshot is reused and the network is not touched. <key> is the cksum of
#      the normalized boxes, so a changed IMPORT_BBOX never reuses another
#      box's snapshot.
#   2. The snapshot becomes .../buildings-<release>-<key>.ndjson.
#   3. php artisan voltis:load-buildings upserts the buildings that intersect
#      the Montenegro border, and voltis:buildings-report writes the statistics
#      to docs/reports/overture-buildings-<release>.md.
# Run scripts/build_pmtiles.sh afterwards for public/tiles/buildings.pmtiles.
#
# Usage: scripts/load_buildings.sh [release]
#   release  Overture release, e.g. 2026-11-19.0 (default: config voltis.overture_release,
#            i.e. OVERTURE_RELEASE in .env)
#
# Every operator value is checked by regex before it is put into SQL.

set -euo pipefail

cd "$(dirname "${BASH_SOURCE[0]}")/.."

if [[ $# -gt 1 ]]; then
    echo "Upotreba: scripts/load_buildings.sh [izdanje]" >&2
    exit 2
fi

if [[ $# -eq 1 ]]; then
    release=$1
else
    release=$(php artisan tinker --execute 'echo config("voltis.overture_release");' || true)
fi

release_pattern='^[0-9]{4}-[0-9]{2}-[0-9]{2}\.[0-9]+$'

if [[ ! $release =~ $release_pattern ]]; then
    printf "Neispravno izdanje Overture-a: '%s' (npr. 2026-11-19.0).\n" "$release" >&2
    exit 2
fi

# One "xmin ymin xmax ymax" line per box, as ImportBbox normalizes them; an
# exception from ImportBbox ends up in the output and fails the check below.
# shellcheck disable=SC2016 # PHP code, $b must reach tinker unexpanded
boxes=$(php artisan tinker --execute 'foreach (App\Support\ImportBbox::boxes() as $b) { echo $b["xmin"]." ".$b["ymin"]." ".$b["xmax"]." ".$b["ymax"].PHP_EOL; }' 2>&1 || true)

box_pattern='^-?[0-9]+(\.[0-9]+)?( -?[0-9]+(\.[0-9]+)?){3}$'
bbox_filter=""

while IFS= read -r box; do
    if [[ ! $box =~ $box_pattern ]]; then
        printf "Neispravan IMPORT_BBOX: '%s'.\n" "$boxes" >&2
        exit 2
    fi

    read -r xmin ymin xmax ymax <<< "$box"
    clause="(bbox.xmin <= ${xmax} AND bbox.xmax >= ${xmin} AND bbox.ymin <= ${ymax} AND bbox.ymax >= ${ymin})"
    bbox_filter="${bbox_filter:+${bbox_filter} OR }${clause}"
done <<< "$boxes"

if ! command -v duckdb >/dev/null 2>&1; then
    echo "duckdb nije instaliran (macOS: brew install duckdb)." >&2
    exit 1
fi

key=$(printf '%s' "$boxes" | cksum | cut -d' ' -f1)
base="storage/app/overture/buildings-${release}-${key}"
parquet="${base}.parquet"
ndjson="${base}.ndjson"
sql=""

trap 'rm -f -- "${parquet}.part" ${sql:+"$sql"}' EXIT

mkdir -p storage/app/overture

if [[ -f $parquet ]]; then
    echo "Snimak već postoji, ne preuzima se ponovo: ${parquet}"
else
    echo "Preuzimanje Overture zgrada (izdanje ${release}) u ${parquet} …"

    tmpdir=${TMPDIR:-/tmp}
    sql=$(mktemp "${tmpdir%/}/voltis-overture-import.XXXXXX")

    sed -e "s|{{release}}|${release}|g" \
        -e "s|{{bbox_filter}}|${bbox_filter}|g" \
        -e "s|{{out}}|${parquet}.part|g" \
        scripts/overture_import.sql > "$sql"

    # -bail: without it DuckDB keeps executing piped statements after an error,
    # so a failed INSTALL/LOAD/SET would still start the country-wide download.
    duckdb -bail < "$sql"
    mv "${parquet}.part" "$parquet"
fi

echo "Pravljenje NDJSON-a: ${ndjson}"
duckdb -c "INSTALL spatial; LOAD spatial; COPY (SELECT id, class, height, num_floors, roof_shape, roof_direction, source, ST_AsGeoJSON(geometry) AS geometry FROM read_parquet('${parquet}')) TO '${ndjson}' (FORMAT JSON);"

php artisan voltis:load-buildings "$ndjson"
php artisan voltis:buildings-report --release="$release" --output="docs/reports/overture-buildings-${release}.md"
