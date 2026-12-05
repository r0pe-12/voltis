<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     *
     * Every tariff, price, factor and loss with its source and validity; a
     * new value is a new row, so the history is kept. A null value with
     * needs_source = true marks a parameter that is not confirmed yet.
     */
    public function up(): void
    {
        Schema::create('parameters', function (Blueprint $table): void {
            $table->string('key');
            $table->date('valid_from');
            $table->decimal('value', 14, 6)->nullable();
            $table->string('unit')->nullable();
            $table->date('valid_to')->nullable();
            $table->text('source_label');
            $table->text('source_url')->nullable();
            $table->date('source_date')->nullable();
            $table->boolean('needs_source');
            $table->text('note')->nullable();

            $table->primary(['key', 'valid_from']);
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::dropIfExists('parameters');
    }
};
