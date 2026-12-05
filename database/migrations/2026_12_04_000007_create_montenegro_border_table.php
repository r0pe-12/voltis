<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * Static Montenegro outline from OpenStreetMap, used to check whether a
     * building lies in Montenegro.
     */
    public function up(): void
    {
        Schema::create('montenegro_border', function (Blueprint $table): void {
            $table->integer('id')->primary();
            $table->geometry('geom', subtype: 'multipolygon', srid: 4326);

            $table->spatialIndex('geom');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('montenegro_border');
    }
};
