<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * One row per roof and UTC hour: forecast (_f) and satellite (_s)
     * irradiance, weather, and expected and measured production.
     */
    public function up(): void
    {
        Schema::create('hourly_series', function (Blueprint $table): void {
            $table->foreignId('roof_id')->constrained()->cascadeOnDelete();
            $table->timestampTz('ts');
            $table->float('ghi_f', precision: 24)->nullable();
            $table->float('dni_f', precision: 24)->nullable();
            $table->float('dhi_f', precision: 24)->nullable();
            $table->float('ghi_s', precision: 24)->nullable();
            $table->float('dni_s', precision: 24)->nullable();
            $table->float('dhi_s', precision: 24)->nullable();
            $table->float('temp_c', precision: 24)->nullable();
            $table->float('wind_ms', precision: 24)->nullable();
            $table->float('kwh_expected', precision: 24)->nullable();
            $table->float('kwh_measured', precision: 24)->nullable();
            $table->timestampTz('updated_at');

            $table->primary(['roof_id', 'ts']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('hourly_series');
    }
};
