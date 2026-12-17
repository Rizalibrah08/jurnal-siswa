<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    /**
     * Run the migrations.
     */
    public function up(): void
    {
        Schema::table('activities', function (Blueprint $table) {
            $table->string('opens_at', 5)->nullable();
        });
        foreach (['Subuh' => '04:00', 'Dzuhur' => '11:30', 'Zuhur' => '11:30', 'Asar' => '15:00', 'Ashar' => '15:00', 'Maghrib' => '18:00', 'Magrib' => '18:00', 'Isya' => '19:00'] as $name => $time) {
            DB::table('activities')->where('category', 'Shalat')->where('name', $name)->update(['opens_at' => $time]);
        }
    }

    /**
     * Reverse the migrations.
     */
    public function down(): void
    {
        Schema::table('activities', function (Blueprint $table) {
            $table->dropColumn('opens_at');
        });
    }
};
