<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * horizon_json is the combined horizon: exactly 36 floats from north,
     * clockwise, every 10°. At most one roof is the landing showcase, which
     * the partial unique index enforces.
     */
    public function up(): void
    {
        Schema::create('roofs', function (Blueprint $table): void {
            $table->id();
            $table->foreignId('user_id')->constrained()->cascadeOnDelete();
            $table->text('building_id')->nullable();
            $table->bigInteger('emapa_building_id')->nullable();
            $table->geometry('geom', subtype: 'polygon', srid: 4326);
            $table->float('area_m2', precision: 24);
            $table->enum('roof_type', ['flat', 'mono', 'gable']);
            $table->float('tilt_deg', precision: 24);
            $table->float('aspect_deg', precision: 24);
            $table->float('usable_factor', precision: 24)->nullable();
            $table->float('kwp', precision: 24);
            $table->float('connection_kw', precision: 24);
            $table->smallInteger('phases');
            $table->enum('building_type', ['house', 'apartment_building', 'other']);
            $table->boolean('has_discount');
            $table->jsonb('horizon_json')->nullable();
            $table->string('grid_cell');
            $table->text('label')->nullable();
            $table->boolean('is_showcase')->default(false);
            $table->timestampTz('forecast_fetched_at')->nullable();
            $table->timestampTz('satellite_fetched_at')->nullable();
            $table->timestampsTz();

            $table->foreign('building_id')->references('id')->on('buildings')->nullOnDelete();
            $table->index('grid_cell');
            $table->spatialIndex('geom');
        });

        DB::statement('CREATE UNIQUE INDEX roofs_is_showcase_unique ON roofs (is_showcase) WHERE is_showcase');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('roofs');
    }
};
