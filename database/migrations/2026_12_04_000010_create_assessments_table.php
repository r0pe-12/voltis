<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * roof_id is null for assessments that were never saved to a roof;
     * economics is null outside Montenegro.
     */
    public function up(): void
    {
        Schema::create('assessments', function (Blueprint $table): void {
            $table->uuid('id')->primary();
            $table->foreignId('roof_id')->nullable()->constrained()->nullOnDelete();
            $table->double('lat');
            $table->double('lng');
            $table->float('tilt_deg', precision: 24);
            $table->float('aspect_deg', precision: 24);
            $table->float('kwp', precision: 24);
            $table->float('kwh_year', precision: 24);
            $table->jsonb('kwh_month');
            $table->float('specific_yield', precision: 24);
            $table->char('horizon_hash', 40);
            $table->jsonb('inputs');
            $table->jsonb('roof_geometry');
            $table->jsonb('horizon');
            $table->boolean('in_montenegro');
            $table->jsonb('rules_fired');
            $table->jsonb('economics')->nullable();
            $table->string('source_version');
            $table->timestampTz('fetched_at');
            $table->timestampsTz();
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('assessments');
    }
};
