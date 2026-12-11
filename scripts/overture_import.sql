-- Overture buildings for the import boxes -> local GeoParquet snapshot.
--
-- Template rendered by scripts/load_buildings.sh, which replaces three tokens
-- (written in double curly braces below) with values it has already checked
-- by regex:
--   release      Overture release, e.g. 2026-11-19.0
--   bbox_filter  one "(bbox.xmin <= xmax AND bbox.xmax >= xmin AND bbox.ymin <= ymax AND bbox.ymax >= ymin)"
--                per import box, joined with " OR " (the building's bbox
--                intersects at least one import box)
--   out          output .parquet path
-- The Montenegro border is applied later by php artisan voltis:load-buildings.
-- Do not run this file directly.

INSTALL spatial; LOAD spatial;
INSTALL httpfs; LOAD httpfs;
SET s3_region = 'us-west-2';

COPY (
    SELECT id, class, height, num_floors, roof_shape, roof_direction,
           sources[1].dataset AS source, geometry
    FROM read_parquet('s3://overturemaps-us-west-2/release/{{release}}/theme=buildings/type=building/*',
                      hive_partitioning = 1)
    WHERE ({{bbox_filter}})
      AND is_underground IS NOT TRUE
) TO '{{out}}' (FORMAT PARQUET);
