<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * PVGIS optimum per 0.025° grid cell, filled lazily.
     */
    public function up(): void
    {
        Schema::create('grid_cells', function (Blueprint $table): void {
            $table->string('cell')->primary();
            $table->double('lat');
            $table->double('lng');
            $table->float('optimal_specific_yield', precision: 24)->nullable();
            $table->timestampTz('fetched_at')->nullable();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('grid_cells');
    }
};
