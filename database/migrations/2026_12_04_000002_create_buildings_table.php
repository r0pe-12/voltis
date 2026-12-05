<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * Overture Maps buildings; the primary key is the Overture GERS id.
     */
    public function up(): void
    {
        Schema::create('buildings', function (Blueprint $table): void {
            $table->text('id')->primary();
            $table->geometry('geom', subtype: 'multipolygon', srid: 4326);
            $table->string('class')->nullable();
            $table->float('height', precision: 24)->nullable();
            $table->smallInteger('num_floors')->nullable();
            $table->string('roof_shape')->nullable();
            $table->float('roof_direction', precision: 24)->nullable();
            $table->string('source')->nullable();
            $table->timestampTz('imported_at');

            $table->spatialIndex('geom');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('buildings');
    }
};
