<?php

namespace App\Services;

use App\Models\Audit;
use App\Models\Enrollment;
use App\Models\Halaqah;
use App\Models\Journal;
use App\Models\Placement;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\User;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;

class StudentService
{
    /** @param Collection<int, Student> $students */
    public function moveToGroup(Collection $students, SchoolClass|Halaqah $target): void
    {
        DB::transaction(function () use ($students, $target) {
            app(JournalService::class)->materialize();
            foreach ($students as $student) {
                $column = $target instanceof SchoolClass ? 'class_id' : 'halaqah_id';
                $student->update([$column => $target->id]);
                $class = $target instanceof SchoolClass ? $target : SchoolClass::findOrFail($student->class_id);
                $halaqah = $target instanceof Halaqah ? $target : Halaqah::findOrFail($student->halaqah_id);
                $start = Journal::where('student_id', $student->id)->whereDate('date', today())->exists() ? today()->addDay() : today();
                $current = $student->placements()->whereNull('ends_on')->orderByDesc('starts_on')->lockForUpdate()->first();
                $placement = ['student_id' => $student->id, 'class_id' => $class->id, 'halaqah_id' => $halaqah->id, 'teacher_id' => $class->teacher_id, 'musyrif_id' => $halaqah->musyrif_id, 'starts_on' => $start];
                if ($current && $current->starts_on->gte($start) && ! Journal::where('placement_id', $current->id)->exists()) {
                    $current->update($placement);
                } else {
                    $current?->update(['ends_on' => $start->copy()->subDay()]);
                    Placement::create($placement);
                }
            }
        });
    }

    public function save(array $data, ?Student $student = null): Student
    {
        return DB::transaction(function () use ($data, $student) {
            $class = SchoolClass::findOrFail($data['class_id']);
            $halaqah = Halaqah::findOrFail($data['halaqah_id']);
            if (! $student) {
                $user = User::create(['name' => 'Wali '.$data['name'], 'email' => 'wali-'.Str::uuid().'@internal.local', 'roles' => ['wali'], 'password' => Carbon::parse($data['birth_date'])->format('dmY'), 'active' => $data['active'] ?? true]);
                $student = Student::create([...$data, 'user_id' => $user->id]);
            } else {
                app(JournalService::class)->materialize();
                $student->update($data);
                $student->user->update(['name' => 'Wali '.$data['name'], 'password' => Carbon::parse($data['birth_date'])->format('dmY'), 'active' => $data['active'] ?? true]);
            }
            $current = $student->placements()->whereNull('ends_on')->first();
            if (! $current || $current->class_id !== $class->id || $current->halaqah_id !== $halaqah->id || $current->teacher_id !== $class->teacher_id || $current->musyrif_id !== $halaqah->musyrif_id) {
                $start = today();
                // A change applies tomorrow if today's journal already exists, preserving its access snapshot.
                if ($current && Journal::where('student_id', $student->id)->whereDate('date', today())->exists()) {
                    $start = today()->addDay();
                }
                if ($current) {
                    $current->update(['ends_on' => $start->copy()->subDay()]);
                }
                Placement::create(['student_id' => $student->id, 'class_id' => $class->id, 'halaqah_id' => $halaqah->id, 'teacher_id' => $class->teacher_id, 'musyrif_id' => $halaqah->musyrif_id, 'starts_on' => $start]);
            }
            if (! $student->active) {
                Enrollment::where('student_id', $student->id)->whereNull('left_on')->update(['left_on' => today()]);
            }
            Audit::record('Simpan santri', 'santri:'.$student->id, ['nis' => $student->nis, 'active' => $student->active]);

            return $student;
        });
    }
}
