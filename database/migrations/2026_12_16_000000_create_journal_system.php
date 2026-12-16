<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::table('users', function (Blueprint $t) {
            $t->string('username')->nullable()->unique();
            $t->json('roles')->nullable();
            $t->boolean('must_change_password')->default(false);
            $t->boolean('active')->default(true);
        });
        Schema::create('school_classes', function (Blueprint $t) {
            $t->id();
            $t->string('name')->unique();
            $t->foreignId('teacher_id')->nullable()->constrained('users');
            $t->timestamps();
        });
        Schema::create('halaqahs', function (Blueprint $t) {
            $t->id();
            $t->string('name')->unique();
            $t->foreignId('musyrif_id')->nullable()->constrained('users');
            $t->timestamps();
        });
        Schema::create('students', function (Blueprint $t) {
            $t->id();
            $t->string('nis')->unique();
            $t->string('name');
            $t->date('birth_date');
            $t->foreignId('user_id')->constrained();
            $t->foreignId('class_id')->constrained('school_classes');
            $t->foreignId('halaqah_id')->constrained();
            $t->boolean('active')->default(true);
            $t->timestamps();
        });
        Schema::create('placements', function (Blueprint $t) {
            $t->id();
            $t->foreignId('student_id')->constrained();
            $t->foreignId('class_id')->constrained('school_classes');
            $t->foreignId('halaqah_id')->constrained();
            $t->foreignId('teacher_id')->nullable()->constrained('users');
            $t->foreignId('musyrif_id')->nullable()->constrained('users');
            $t->date('starts_on');
            $t->date('ends_on')->nullable();
            $t->timestamps();
        });
        Schema::create('periods', function (Blueprint $t) {
            $t->id();
            $t->string('name');
            $t->date('start_date');
            $t->date('end_date');
            $t->unsignedInteger('retention_days')->default(365);
            $t->timestamps();
        });
        Schema::create('enrollments', function (Blueprint $t) {
            $t->id();
            $t->foreignId('period_id')->constrained();
            $t->foreignId('student_id')->constrained();
            $t->date('joined_on');
            $t->date('left_on')->nullable();
            $t->unique(['period_id', 'student_id']);
            $t->timestamps();
        });
        Schema::create('activities', function (Blueprint $t) {
            $t->id();
            $t->foreignId('period_id')->constrained();
            $t->string('name');
            $t->string('category');
            $t->json('weekdays');
            $t->unsignedInteger('position')->default(0);
            $t->timestamps();
        });
        Schema::create('journals', function (Blueprint $t) {
            $t->id();
            $t->foreignId('student_id')->constrained();
            $t->foreignId('period_id')->constrained();
            $t->foreignId('placement_id')->constrained();
            $t->date('date');
            $t->json('answers')->nullable();
            $t->text('testimony')->nullable();
            $t->text('suggestion')->nullable();
            $t->string('status')->default('draft');
            $t->unsignedInteger('version')->default(0);
            $t->string('photo_path')->nullable();
            $t->boolean('photo_evidence')->default(false);
            $t->timestamp('photo_purged_at')->nullable();
            $t->timestamp('submitted_at')->nullable();
            $t->foreignId('reviewer_id')->nullable()->constrained('users');
            $t->timestamp('reviewed_at')->nullable();
            $t->text('correction_note')->nullable();
            $t->timestamp('reopened_until')->nullable();
            $t->timestamps();
            $t->unique(['student_id', 'period_id', 'date']);
        });
        Schema::create('audits', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->nullable()->constrained();
            $t->string('action');
            $t->string('subject');
            $t->json('details')->nullable();
            $t->timestamps();
        });
        Schema::create('notices', function (Blueprint $t) {
            $t->id();
            $t->foreignId('user_id')->constrained();
            $t->string('key')->unique();
            $t->text('message');
            $t->string('url')->default('/laporan');
            $t->timestamp('read_at')->nullable();
            $t->timestamps();
        });
    }

    public function down(): void
    {
        foreach (['notices', 'audits', 'journals', 'activities', 'enrollments', 'periods', 'placements', 'students', 'halaqahs', 'school_classes'] as $table) {
            Schema::dropIfExists($table);
        }
        Schema::table('users', fn (Blueprint $t) => $t->dropColumn(['username', 'roles', 'must_change_password', 'active']));
    }
};
