<?php

namespace App\Support;

use Illuminate\Contracts\Database\Query\Expression;
use Illuminate\Database\Grammar;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use InvalidArgumentException;

/**
 * PostGIS expressions for writing and reading geometry columns.
 *
 * Geometry is always stored in SRID 4326; areas in square metres are measured
 * in UTM zone 34N (EPSG:32634). GeoJSON and numbers enter SQL only through
 * DB::escape() and column names only through the grammar's identifier quoting.
 * Each static method returns a raw query expression (this class implements the
 * Expression contract, so the SQL built from escaped values is not limited to
 * literal strings as DB::raw() is).
 */
class Geo implements Expression
{
    private const int STORAGE_SRID = 4326;

    private const int WEB_MERCATOR_SRID = 3857;

    private const int METRIC_SRID = 32634;

    private function __construct(private readonly string $sql) {}

    /**
     * Geometry from GeoJSON in longitude/latitude (EPSG:4326).
     *
     * @param  array<string, mixed>  $geometry
     */
    public static function fromGeoJson(array $geometry): Expression
    {
        return new self(sprintf(
            'ST_SetSRID(ST_GeomFromGeoJSON(%s), %d)',
            self::escapedJson($geometry),
            self::STORAGE_SRID,
        ));
    }

    /**
     * Geometry from GeoJSON in Web Mercator metres (EPSG:3857, e.g. eMapa), transformed to 4326.
     *
     * @param  array<string, mixed>  $geometry
     */
    public static function fromWebMercatorGeoJson(array $geometry): Expression
    {
        return new self(sprintf(
            'ST_Transform(ST_SetSRID(ST_GeomFromGeoJSON(%s), %d), %d)',
            self::escapedJson($geometry),
            self::WEB_MERCATOR_SRID,
            self::STORAGE_SRID,
        ));
    }

    /**
     * Promote a geometry to its multi variant (for multipolygon and multilinestring columns).
     */
    public static function multi(Expression $geom): Expression
    {
        return new self('ST_Multi('.DB::getQueryGrammar()->getValue($geom).')');
    }

    /**
     * Point in 4326; PostGIS takes longitude first.
     */
    public static function point(float $lat, float $lng): Expression
    {
        if (! is_finite($lat) || ! is_finite($lng)) {
            throw new InvalidArgumentException('Coordinates must be finite numbers.');
        }

        return new self(sprintf(
            'ST_SetSRID(ST_MakePoint(%s, %s), %d)',
            DB::escape($lng),
            DB::escape($lat),
            self::STORAGE_SRID,
        ));
    }

    /**
     * Select a geometry column as GeoJSON, aliased as the given name or "<column>_geojson".
     */
    public static function selectGeoJson(string $column = 'geom', ?string $as = null): Expression
    {
        $grammar = DB::getQueryGrammar();

        return new self(sprintf(
            'ST_AsGeoJSON(%s)::json as %s',
            $grammar->wrap($column),
            $grammar->wrap($as ?? Str::afterLast($column, '.').'_geojson'),
        ));
    }

    /**
     * Area of a geometry column in square metres, measured in UTM zone 34N.
     */
    public static function areaM2(string $column = 'geom'): Expression
    {
        return new self(sprintf(
            'ST_Area(ST_Transform(%s, %d))',
            DB::getQueryGrammar()->wrap($column),
            self::METRIC_SRID,
        ));
    }

    /**
     * The SQL of this expression.
     */
    public function getValue(Grammar $grammar): string
    {
        return $this->sql;
    }

    /**
     * @param  array<string, mixed>  $geometry
     */
    private static function escapedJson(array $geometry): string
    {
        return DB::escape(json_encode($geometry, JSON_THROW_ON_ERROR));
    }
}
