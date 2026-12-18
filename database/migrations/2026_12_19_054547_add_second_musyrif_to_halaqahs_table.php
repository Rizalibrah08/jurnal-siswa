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
        Schema::table('halaqahs', function (Blueprint $table) {
            $table->foreignId('second_musyrif_id')->nullable()->constrained('users');
        });
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('halaqahs', function (Blueprint $table) {
            $table->dropConstrainedForeignId('second_musyrif_id');
        });
    }
};
