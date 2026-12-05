<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * eMapa cadastre buildings fetched per click; the primary key is the
     * eMapa feature id, so it is not auto-incremented.
     */
    public function up(): void
    {
        Schema::create('buildings_emapa', function (Blueprint $table): void {
            $table->bigInteger('id')->primary();
            $table->text('parcel_no');
            $table->text('cadastral_municipality');
            $table->text('municipality');
            $table->float('area_m2', precision: 24);
            $table->float('height_m', precision: 24)->nullable();
            $table->text('roof_code')->nullable();
            $table->geometry('geom', subtype: 'multipolygon', srid: 4326);
            $table->timestampTz('fetched_at');

            $table->spatialIndex('geom');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('buildings_emapa');
    }
};
