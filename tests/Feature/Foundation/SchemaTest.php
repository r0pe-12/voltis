<?php

use Carbon\CarbonImmutable;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

dataset('tables', [
    'users' => ['users', ['id', 'email', 'name', 'remember_token', 'created_at', 'updated_at']],
    'magic_link_tokens' => ['magic_link_tokens', ['id', 'user_id', 'token_hash', 'expires_at', 'used_at', 'created_at']],
    'buildings' => ['buildings', ['id', 'geom', 'class', 'height', 'num_floors', 'roof_shape', 'roof_direction', 'source', 'imported_at']],
    'buildings_emapa' => ['buildings_emapa', ['id', 'parcel_no', 'cadastral_municipality', 'municipality', 'area_m2', 'height_m', 'roof_code', 'geom', 'fetched_at']],
    'parcels' => ['parcels', ['id', 'parcel_no', 'cadastral_municipality', 'municipality', 'geom', 'fetched_at']],
    'addresses' => ['addresses', ['id', 'label', 'settlement', 'street', 'house_no', 'lat', 'lng', 'point', 'source', 'fetched_at']],
    'streets' => ['streets', ['id', 'name', 'geom', 'source', 'fetched_at']],
    'montenegro_border' => ['montenegro_border', ['id', 'geom']],
    'grid_cells' => ['grid_cells', ['cell', 'lat', 'lng', 'optimal_specific_yield', 'fetched_at']],
    'roofs' => ['roofs', [
        'id', 'user_id', 'building_id', 'emapa_building_id', 'geom', 'area_m2', 'roof_type', 'tilt_deg', 'aspect_deg',
        'usable_factor', 'kwp', 'connection_kw', 'phases', 'building_type', 'has_discount', 'horizon_json', 'grid_cell',
        'label', 'is_showcase', 'forecast_fetched_at', 'satellite_fetched_at', 'created_at', 'updated_at',
    ]],
    'assessments' => ['assessments', [
        'id', 'roof_id', 'lat', 'lng', 'tilt_deg', 'aspect_deg', 'kwp', 'kwh_year', 'kwh_month', 'specific_yield',
        'horizon_hash', 'inputs', 'roof_geometry', 'horizon', 'in_montenegro', 'rules_fired', 'economics',
        'source_version', 'fetched_at', 'created_at', 'updated_at',
    ]],
    'hourly_series' => ['hourly_series', [
        'roof_id', 'ts', 'ghi_f', 'dni_f', 'dhi_f', 'ghi_s', 'dni_s', 'dhi_s', 'temp_c', 'wind_ms',
        'kwh_expected', 'kwh_measured', 'updated_at',
    ]],
    'actual_production' => ['actual_production', ['roof_id', 'day', 'kwh', 'source', 'created_at']],
    'calibrations' => ['calibrations', ['roof_id', 'k', 'window_days', 'deviation_before_pct', 'deviation_after_pct', 'computed_at']],
    'parameters' => ['parameters', [
        'key', 'valid_from', 'value', 'unit', 'valid_to', 'source_label', 'source_url', 'source_date', 'needs_source', 'note',
    ]],
    'document_packs' => ['document_packs', ['id', 'assessment_id', 'user_id', 'step_status', 'dates', 'created_at', 'updated_at']],
]);

it('creates every table with its columns', function (string $table, array $columns): void {
    expect(Schema::hasColumns($table, $columns))->toBeTrue();
})->with('tables');

it('stores geometry in 4326 with the right types', function (): void {
    $geometryColumns = collect(DB::select('select f_table_name, f_geometry_column, type, srid from geometry_columns'))
        ->map(fn (stdClass $column): string => "{$column->f_table_name}.{$column->f_geometry_column} {$column->type} {$column->srid}");

    expect($geometryColumns->all())->toContain(
        'roofs.geom POLYGON 4326',
        'addresses.point POINT 4326',
        'streets.geom MULTILINESTRING 4326',
        'buildings.geom MULTIPOLYGON 4326',
    );
});

it('keeps no password on users', function (): void {
    expect(Schema::hasColumn('users', 'password'))->toBeFalse();
});

it('stores times as utc instants whatever the server time zone is', function (): void {
    $createdAt = CarbonImmutable::parse('2026-12-04T10:00:00Z');

    DB::table('users')->insert(['email' => 'test@example.com', 'created_at' => $createdAt, 'updated_at' => $createdAt]);

    expect(DB::connection()->getConfig('timezone'))->toBe('UTC')
        ->and(DB::scalar('show timezone'))->toBe('UTC')
        ->and(DB::scalar('select extract(epoch from created_at)::bigint from users where email = ?', ['test@example.com']))->toBe(1796378400);
});
