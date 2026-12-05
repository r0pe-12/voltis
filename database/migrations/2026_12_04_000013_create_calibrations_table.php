<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * The latest calibration of each roof; the roof id is the primary key.
     */
    public function up(): void
    {
        Schema::create('calibrations', function (Blueprint $table): void {
            $table->foreignId('roof_id')->primary()->constrained()->cascadeOnDelete();
            $table->float('k', precision: 24)->nullable();
            $table->integer('window_days');
            $table->float('deviation_before_pct', precision: 24)->nullable();
            $table->float('deviation_after_pct', precision: 24)->nullable();
            $table->timestampTz('computed_at');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('calibrations');
    }
};
