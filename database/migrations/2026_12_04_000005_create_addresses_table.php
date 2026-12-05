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
     * Own geocoding index built from the eMapa address bulk; the trigram
     * index on the label serves the address search.
     */
    public function up(): void
    {
        Schema::create('addresses', function (Blueprint $table): void {
            $table->id();
            $table->text('label');
            $table->text('settlement');
            $table->text('street');
            $table->text('house_no')->nullable();
            $table->decimal('lat', 9, 6);
            $table->decimal('lng', 9, 6);
            $table->geometry('point', subtype: 'point', srid: 4326);
            $table->text('source');
            $table->timestampTz('fetched_at');

            $table->unique(['label', 'lat', 'lng']);
            $table->spatialIndex('point');
        });

        DB::statement('CREATE INDEX addresses_label_trgm_index ON addresses USING gin (label gin_trgm_ops)');
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('addresses');
    }
};
