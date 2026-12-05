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
     * eMapa streets, the geocoding fallback when there is no house number;
     * the primary key is the eMapa feature id.
     */
    public function up(): void
    {
        Schema::create('streets', function (Blueprint $table): void {
            $table->bigInteger('id')->primary();
            $table->text('name');
            $table->geometry('geom', subtype: 'multilinestring', srid: 4326);
            $table->text('source');
            $table->timestampTz('fetched_at');

            $table->spatialIndex('geom');
        });

        DB::statement('CREATE INDEX streets_name_trgm_index ON streets USING gin (name gin_trgm_ops)');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('streets');
    }
};
