<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * eMapa cadastre parcels fetched per click; the primary key is the eMapa
     * feature id.
     */
    public function up(): void
    {
        Schema::create('parcels', function (Blueprint $table): void {
            $table->bigInteger('id')->primary();
            $table->text('parcel_no');
            $table->text('cadastral_municipality');
            $table->text('municipality');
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
        Schema::dropIfExists('parcels');
    }
};
