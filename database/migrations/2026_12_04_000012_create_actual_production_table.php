<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::create('actual_production', function (Blueprint $table): void {
            $table->foreignId('roof_id')->constrained()->cascadeOnDelete();
            $table->date('day');
            $table->float('kwh', precision: 24);
            $table->enum('source', ['manual', 'csv', 'inverter']);
            $table->timestampTz('created_at');

            $table->primary(['roof_id', 'day']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('actual_production');
    }
};
