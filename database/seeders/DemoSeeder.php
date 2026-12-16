<?php

namespace Database\Seeders;

use App\Http\Controllers\AdminController;
use App\Models\Enrollment;
use App\Models\Halaqah;
use App\Models\Period;
use App\Models\Placement;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\User;
use App\Services\JournalService;
use Illuminate\Database\Seeder;

class DemoSeeder extends Seeder
{
    public function run(): void
    {
        if (! app()->environment('local', 'testing')) {
            throw new \RuntimeException('Seeder demo hanya boleh pada local/testing.');
        }
        $admin = User::firstOrCreate(['username' => 'admin'], ['name' => 'Admin Sekolah', 'email' => 'admin@example.test', 'password' => 'AdminSantri!2026', 'roles' => ['admin']]);
        $musyrif = User::firstOrCreate(['username' => 'ridwan'], ['name' => 'Ustaz M. Ridwan', 'email' => 'ridwan@example.test', 'password' => 'PetugasSantri!2026', 'roles' => ['musyrif', 'wali_kelas']]);
        $teacher = User::firstOrCreate(['username' => 'nuraini'], ['name' => 'Ustazah Nur Aini', 'email' => 'nuraini@example.test', 'password' => 'PetugasSantri!2026', 'roles' => ['wali_kelas']]);
        $other = User::firstOrCreate(['username' => 'hasan'], ['name' => 'Ustaz Hasan', 'email' => 'hasan@example.test', 'password' => 'PetugasSantri!2026', 'roles' => ['musyrif']]);
        $class = SchoolClass::firstOrCreate(['name' => 'Kelas 8A'], ['teacher_id' => $teacher->id]);
        $class2 = SchoolClass::firstOrCreate(['name' => 'Kelas 9A'], ['teacher_id' => $musyrif->id]);
        $halaqah = Halaqah::firstOrCreate(['name' => 'Al Fatih'], ['musyrif_id' => $musyrif->id]);
        $halaqah2 = Halaqah::firstOrCreate(['name' => 'Al Ikhlas'], ['musyrif_id' => $other->id]);
        $period = Period::firstOrCreate(['name' => 'Jurnal Kegiatan di Rumah'], ['start_date' => today()->startOfWeek(), 'end_date' => today()->addDays(14), 'retention_days' => 365]);
        if (! $period->activities()->exists()) {
            AdminController::defaultActivities($period);
        }
        foreach (['Ahmad Fauzan', 'Muhammad Rafi Pratama', 'Abdullah Fikri', 'Zaid Alfarizi', 'Umar Faruq', 'Ali Zulfikar', 'Yusuf Ramadhan', 'Ibrahim Hakim'] as $i => $name) {
            $c = $i < 6 ? $class : $class2;
            $h = $i < 6 ? $halaqah : $halaqah2;
            $user = User::firstOrCreate(['email' => 'wali'.$i.'@example.test'], ['name' => 'Wali '.$name, 'password' => '15032013', 'roles' => ['wali']]);
            $s = Student::firstOrCreate(['nis' => '2026070'.(187 + $i)], ['name' => $name, 'birth_date' => '2013-03-15', 'user_id' => $user->id, 'class_id' => $c->id, 'halaqah_id' => $h->id]);
            Placement::firstOrCreate(['student_id' => $s->id, 'starts_on' => $period->start_date], ['class_id' => $c->id, 'halaqah_id' => $h->id, 'teacher_id' => $c->teacher_id, 'musyrif_id' => $h->musyrif_id]);
            Enrollment::firstOrCreate(['period_id' => $period->id, 'student_id' => $s->id], ['joined_on' => $period->start_date]);
        }
        app(JournalService::class)->materialize();
    }
}
