<?php

namespace App\Http\Controllers;

use App\Models\Activity;
use App\Models\Audit;
use App\Models\Enrollment;
use App\Models\Halaqah;
use App\Models\Period;
use App\Models\Placement;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\User;
use App\Services\JournalService;
use App\Services\StudentService;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use PhpOffice\PhpSpreadsheet\IOFactory;

class AdminController extends Controller
{
    public function index(Request $request)
    {
        return Inertia::render('Admin', [
            'section' => $request->segment(2) ?? 'murid',
            'students' => Student::with('schoolClass', 'halaqah')->orderBy('name')->get()->map(fn ($s) => [...$s->toArray(), 'birth_date' => $s->birth_date->toDateString()]),
            'staff' => User::whereJsonDoesntContain('roles', 'wali')->get(['id', 'name', 'username', 'roles', 'active', 'must_change_password']),
            'classes' => SchoolClass::with('teacher')->orderBy('name')->get(), 'halaqahs' => Halaqah::with('musyrif', 'secondMusyrif')->orderBy('name')->get(),
            'periods' => Period::with('activities', 'enrollments.student')->orderByDesc('start_date')->get()->map(fn ($p) => [
                ...$p->toArray(), 'start_date' => $p->start_date->toDateString(), 'end_date' => $p->end_date->toDateString(), 'started' => $p->isStarted(),
                'activities' => $p->activities->map(fn (Activity $activity) => [...$activity->toArray(), 'opens_at' => $activity->openingActivityFor($p)?->opens_at, 'follows_prayer' => $activity->followedPrayer()]),
            ]),
            'audits' => Audit::with('user:id,name')->latest()->limit(100)->get(),
        ]);
    }

    private function studentRules(?Student $student = null): array
    {
        return ['gender' => 'sometimes|nullable|in:male,female', 'nis' => ['required', 'string', 'max:50', Rule::unique('students')->ignore($student?->id)], 'name' => 'required|string|max:150', 'birth_date' => 'required|date|before:today', 'class_id' => 'required|exists:school_classes,id', 'halaqah_id' => 'required|exists:halaqahs,id', 'active' => 'required|boolean'];
    }

    public function student(Request $request, ?Student $student = null)
    {
        app(StudentService::class)->save($request->validate($this->studentRules($student)), $student);

        return back()->with('success', 'Data santri berhasil disimpan.');
    }

    public function staff(Request $request)
    {
        $data = $request->validate(['name' => 'required|string|max:150', 'username' => 'required|alpha_dash|max:80|unique:users,username', 'roles' => 'required|array|min:1', 'roles.*' => 'in:admin,musyrif,wali_kelas']);
        $password = Str::password(14);
        $user = User::create([...$data, 'email' => Str::uuid().'@internal.local', 'password' => $password, 'must_change_password' => true]);
        Audit::record('Buat petugas', 'akun:'.$user->id, ['roles' => $user->roles]);

        return back()->with('success', 'Akun petugas dibuat. Catat password sementara berikut.')->with('temporary_password', $password);
    }

    public function updateStaff(Request $request, User $user): RedirectResponse
    {
        abort_if($user->hasRole('wali'), 403);
        $data = $request->validate([
            'name' => 'required|string|max:150',
            'username' => ['required', 'alpha_dash', 'max:80', Rule::unique('users', 'username')->ignore($user)],
            'roles' => 'required|array|min:1',
            'roles.*' => 'required|distinct|in:admin,musyrif,wali_kelas',
            'active' => 'sometimes|required|boolean',
        ], [
            'name.required' => 'Nama lengkap wajib diisi.',
            'name.max' => 'Nama lengkap maksimal 150 karakter.',
            'username.required' => 'Username wajib diisi.',
            'username.alpha_dash' => 'Username hanya boleh berisi huruf, angka, tanda hubung, dan garis bawah.',
            'username.max' => 'Username maksimal 80 karakter.',
            'username.unique' => 'Username sudah digunakan akun lain.',
            'roles.required' => 'Pilih minimal satu peran petugas.',
            'roles.array' => 'Pilihan peran petugas tidak valid.',
            'roles.min' => 'Pilih minimal satu peran petugas.',
            'roles.*.required' => 'Pilihan peran petugas tidak valid.',
            'roles.*.distinct' => 'Peran petugas tidak boleh berulang.',
            'roles.*.in' => 'Pilihan peran petugas tidak valid.',
        ]);

        if ($user->is($request->user()) && ! in_array('admin', $data['roles'], true)) {
            throw ValidationException::withMessages(['roles' => 'Peran admin pada akun sendiri tidak dapat dihapus.']);
        }
        if ($user->is($request->user()) && isset($data['active']) && ! $data['active']) {
            throw ValidationException::withMessages(['active' => 'Akun admin yang sedang digunakan tidak dapat dinonaktifkan.']);
        }
        if (! in_array('wali_kelas', $data['roles'], true) && SchoolClass::where('teacher_id', $user->id)->exists()) {
            throw ValidationException::withMessages(['roles' => 'Pindahkan penugasan kelas terlebih dahulu sebelum menghapus peran wali kelas.']);
        }
        if (! in_array('musyrif', $data['roles'], true) && Halaqah::assignedTo($user->id)->exists()) {
            throw ValidationException::withMessages(['roles' => 'Pindahkan penugasan halaqoh terlebih dahulu sebelum menghapus peran musyrif.']);
        }

        DB::transaction(function () use ($request, $user, $data) {
            $before = $user->only('name', 'username', 'roles', 'active');
            $user->update($data);
            if (! $user->active) {
                DB::table('sessions')->where('user_id', $user->id)->delete();
            }
            if ($user->wasChanged('roles')) {
                DB::table('sessions')->where('user_id', $user->id)->where('id', '!=', $request->session()->getId())->delete();
                if ($user->is($request->user()) && ! in_array($request->session()->get('role'), $data['roles'], true)) {
                    $request->session()->put('role', 'admin');
                }
            }
            Audit::record('Ubah petugas', 'akun:'.$user->id, ['before' => $before, 'after' => $user->only('name', 'username', 'roles', 'active')]);
        });

        return back()->with('success', 'Data petugas berhasil diperbarui.');
    }

    public function reset(Request $request, User $user)
    {
        abort_if($user->hasRole('wali'), 403);
        $password = Str::password(14);
        $user->update(['password' => $password, 'must_change_password' => true]);
        // Invalidate every existing session of the account after an administrative reset.
        DB::table('sessions')->where('user_id', $user->id)->delete();
        Audit::record('Reset password', 'akun:'.$user->id);

        return back()->with('success', 'Password direset; pengguna wajib menggantinya saat masuk.')->with('temporary_password', $password);
    }

    public function group(Request $request)
    {
        $kind = $request->validate(['kind' => 'required|in:class,halaqah'])['kind'];
        $data = $this->groupAttributes($request, $kind);
        $model = $kind === 'class' ? SchoolClass::class : Halaqah::class;
        $model::create($data);
        Audit::record('Buat kelompok', $kind, ['name' => $data['name']]);

        return back()->with('success', 'Kelompok berhasil ditambahkan.');
    }

    public function assign(Request $request, string $kind, int $id)
    {
        abort_unless(in_array($kind, ['class', 'halaqah']), 404);
        $group = ($kind === 'class' ? SchoolClass::class : Halaqah::class)::findOrFail($id);
        $data = $this->groupAttributes($request, $kind, $group);
        DB::transaction(function () use ($kind, $id, $group, $data) {
            $assignment = $kind === 'class' ? 'teacher_id' : 'musyrif_id';
            $group->fill($data);
            $assignmentChanged = $group->isDirty($assignment);
            if ($assignmentChanged) {
                app(JournalService::class)->materialize();
            }
            $group->save();
            if ($assignmentChanged) {
                foreach (Student::where($kind === 'class' ? 'class_id' : 'halaqah_id', $id)->get() as $student) {
                    app(StudentService::class)->save(['nis' => $student->nis, 'name' => $student->name, 'birth_date' => $student->birth_date->toDateString(), 'class_id' => $student->class_id, 'halaqah_id' => $student->halaqah_id, 'active' => $student->active], $student);
                }
            }
            Audit::record('Ubah kelompok', $kind.':'.$id, $data);
        });

        return back()->with('success', 'Kelompok berhasil diperbarui. Penugasan petugas langsung berlaku untuk seluruh laporan kelas atau halaqoh, termasuk laporan sebelumnya.');
    }

    public function deleteGroup(string $kind, int $id): RedirectResponse
    {
        abort_unless(in_array($kind, ['class', 'halaqah'], true), 404);
        $model = $kind === 'class' ? SchoolClass::class : Halaqah::class;
        $column = $kind === 'class' ? 'class_id' : 'halaqah_id';
        DB::transaction(function () use ($model, $column, $kind, $id) {
            $group = $model::lockForUpdate()->findOrFail($id);
            if (Student::where($column, $id)->exists()) {
                throw ValidationException::withMessages(['group' => 'Kelompok masih memiliki santri. Pindahkan santrinya terlebih dahulu.']);
            }
            if (Placement::where($column, $id)->exists()) {
                throw ValidationException::withMessages(['group' => 'Kelompok memiliki riwayat penempatan atau jurnal sehingga tidak dapat dihapus. Gunakan Ubah untuk memperbaiki nama.']);
            }
            $name = $group->name;
            $group->delete();
            Audit::record('Hapus kelompok', $kind.':'.$id, ['name' => $name]);
        });

        return back()->with('success', 'Kelompok yang salah input berhasil dihapus.');
    }

    public function transferGroup(Request $request, string $kind, int $id): RedirectResponse
    {
        abort_unless(in_array($kind, ['class', 'halaqah'], true), 404);
        $model = $kind === 'class' ? SchoolClass::class : Halaqah::class;
        $column = $kind === 'class' ? 'class_id' : 'halaqah_id';
        $model::findOrFail($id);
        $data = $request->validate([
            'target_id' => ['required', 'integer', Rule::notIn([$id]), Rule::exists($kind === 'class' ? 'school_classes' : 'halaqahs', 'id')],
            'student_ids' => 'required|array|min:1|max:1000',
            'student_ids.*' => ['required', 'integer', 'distinct', Rule::exists('students', 'id')->where($column, $id)],
        ], [
            'target_id.required' => 'Pilih kelompok tujuan.',
            'target_id.not_in' => 'Kelompok tujuan harus berbeda dari kelompok asal.',
            'target_id.exists' => 'Kelompok tujuan tidak ditemukan.',
            'student_ids.required' => 'Pilih minimal satu santri untuk dipindahkan.',
            'student_ids.min' => 'Pilih minimal satu santri untuk dipindahkan.',
            'student_ids.*.exists' => 'Pilihan santri berubah atau bukan anggota kelompok asal. Muat ulang halaman.',
            'student_ids.*.distinct' => 'Santri yang dipilih tidak boleh berulang.',
        ]);
        DB::transaction(function () use ($model, $column, $kind, $id, $data) {
            $groups = $model::whereIn('id', [$id, $data['target_id']])->orderBy('id')->lockForUpdate()->get()->keyBy('id');
            abort_unless($groups->count() === 2, 404);
            $students = Student::where($column, $id)->whereIn('id', $data['student_ids'])->orderBy('id')->lockForUpdate()->get();
            if ($students->count() !== count($data['student_ids'])) {
                throw ValidationException::withMessages(['student_ids' => 'Keanggotaan santri telah berubah. Muat ulang halaman sebelum memindahkan.']);
            }
            app(StudentService::class)->moveToGroup($students, $groups->get($data['target_id']));
            Audit::record('Pindah santri', $kind.':'.$id, ['target_id' => (int) $data['target_id'], 'student_ids' => $students->modelKeys()]);
        });

        return back()->with('success', count($data['student_ids']).' santri berhasil dipindahkan. Riwayat jurnal tetap pada kelompok asal; jika jurnal hari ini sudah terbentuk, kelompok baru berlaku untuk jurnal berikutnya.');
    }

    private function groupAttributes(Request $request, string $kind, SchoolClass|Halaqah|null $group = null): array
    {
        $data = $request->validate([
            'name' => [$group ? 'sometimes' : 'required', 'required', 'string', 'max:100', Rule::unique($kind === 'class' ? 'school_classes' : 'halaqahs', 'name')->ignore($group?->id)],
            'staff_id' => 'sometimes|nullable|integer|exists:users,id',
            'second_staff_id' => $kind === 'halaqah' ? 'sometimes|nullable|integer|exists:users,id' : 'prohibited',
        ], [
            'name.required' => 'Nama kelompok wajib diisi.',
            'name.unique' => 'Nama kelompok sudah digunakan.',
            'name.max' => 'Nama kelompok maksimal 100 karakter.',
            'staff_id.exists' => 'Petugas tidak ditemukan.',
            'second_staff_id.exists' => 'Musyrif kedua tidak ditemukan.',
            'second_staff_id.prohibited' => 'Kelas hanya dapat memiliki satu wali kelas.',
        ]);
        $attributes = isset($data['name']) ? ['name' => $data['name']] : [];
        $slots = ['staff_id' => $kind === 'class' ? 'teacher_id' : 'musyrif_id'];
        if ($kind === 'halaqah') {
            $slots['second_staff_id'] = 'second_musyrif_id';
        }
        foreach ($slots as $field => $column) {
            if (! array_key_exists($field, $data)) {
                continue;
            }
            $staff = $data[$field] ? User::findOrFail($data[$field]) : null;
            if ($staff && (! $staff->hasRole($kind === 'class' ? 'wali_kelas' : 'musyrif') || $staff->hasRole('wali'))) {
                throw ValidationException::withMessages([$field => 'Peran petugas tidak sesuai.']);
            }
            if ($staff && ! $staff->active && $staff->id !== $group?->$column) {
                throw ValidationException::withMessages([$field => 'Akun petugas nonaktif tidak dapat diberi penugasan baru.']);
            }
            $attributes[$column] = $staff?->id;
        }
        if ($kind === 'halaqah') {
            $first = array_key_exists('musyrif_id', $attributes) ? $attributes['musyrif_id'] : $group?->musyrif_id;
            $second = array_key_exists('second_musyrif_id', $attributes) ? $attributes['second_musyrif_id'] : $group?->second_musyrif_id;
            if ($second && (! $first || $first === $second)) {
                throw ValidationException::withMessages(['second_staff_id' => 'Pilih musyrif pertama terlebih dahulu dan gunakan dua petugas yang berbeda.']);
            }
        }

        return $attributes;
    }

    public function period(Request $request)
    {
        $data = $request->validate(['name' => 'required|string|max:150', 'start_date' => 'required|date', 'end_date' => 'required|date|after_or_equal:start_date', 'retention_days' => 'required|integer|min:7|max:3650']);
        DB::transaction(function () use ($data) {
            // Serialize range validation on PostgreSQL to prevent simultaneous overlapping inserts.
            if (DB::getDriverName() === 'pgsql') {
                DB::statement('SELECT pg_advisory_xact_lock(726431)');
            }
            if (Period::whereDate('start_date', '<=', $data['end_date'])->whereDate('end_date', '>=', $data['start_date'])->exists()) {
                throw ValidationException::withMessages(['start_date' => 'Tanggal bertumpang tindih dengan periode lain.']);
            }
            $period = Period::create($data);
            $this->defaultActivities($period);
            Audit::record('Buat periode', 'periode:'.$period->id, $data);
        });

        return back()->with('success', 'Periode dibuat. Atur kegiatan dan pilih peserta.');
    }

    public static function defaultActivities(Period $period): void
    {
        $groups = ['Shalat' => ['Subuh', 'Dzuhur', 'Asar', 'Maghrib', 'Isya', 'Sunnah Rawatib', 'Tahajud', 'Dhuha'], 'Murojaah' => ['Bakda Subuh', 'Bakda Dhuha', 'Bakda Maghrib'], 'Tugas di rumah' => ['Membantu ibu', 'Membantu ayah', 'Membantu saudara']];
        $pos = 0;
        foreach ($groups as $category => $names) {
            foreach ($names as $name) {
                Activity::create(['period_id' => $period->id, 'name' => $name, 'category' => $category, 'weekdays' => [1, 2, 3, 4, 5, 6, 7], 'opens_at' => $category === 'Shalat' ? (Activity::DEFAULT_OPENING_TIMES[$name] ?? null) : null, 'position' => $pos++]);
            }
        }
        foreach (['Shaum Senin' => 1, 'Shaum Kamis' => 4] as $name => $day) {
            Activity::create(['period_id' => $period->id, 'name' => $name, 'category' => 'Shaum sunnah', 'weekdays' => [$day], 'position' => $pos++]);
        }
    }

    public function retention(Request $request, Period $period)
    {
        $data = $request->validate(['retention_days' => 'required|integer|min:7|max:3650']);
        $period->update($data);
        Audit::record('Ubah retensi', 'periode:'.$period->id, $data);

        return back()->with('success', 'Masa simpan foto diperbarui.');
    }

    public function activity(Request $request, Period $period)
    {
        abort_if($period->isStarted(), 423, 'Kegiatan dikunci karena periode sudah dimulai.');
        $data = $request->validate(['name' => 'required|string|max:150', 'category' => 'required|in:Shalat,Murojaah,Shaum sunnah,Tugas di rumah', 'weekdays' => 'required|array|min:1', 'weekdays.*' => 'integer|between:1,7']);
        $period->activities()->create([...$data, 'position' => $period->activities()->count()]);
        Audit::record('Tambah kegiatan', 'periode:'.$period->id, $data);

        return back()->with('success', 'Kegiatan ditambahkan.');
    }

    public function removeActivity(Request $request, Period $period, Activity $activity)
    {
        abort_unless($activity->period_id === $period->id, 404);
        abort_if($period->isStarted(), 423, 'Kegiatan periode sudah dikunci.');
        Audit::record('Hapus kegiatan', 'periode:'.$period->id, ['name' => $activity->name]);
        $activity->delete();

        return back()->with('success', 'Kegiatan dihapus.');
    }

    public function updateActivity(Request $request, Period $period, Activity $activity)
    {
        abort_unless($activity->period_id === $period->id, 404);
        abort_if($period->isStarted(), 423, 'Kegiatan dikunci karena periode sudah dimulai.');
        $data = $request->validate(['name' => 'required|string|max:150', 'category' => 'required|in:Shalat,Murojaah,Shaum sunnah,Tugas di rumah', 'weekdays' => 'required|array|min:1', 'weekdays.*' => 'integer|between:1,7']);
        $activity->update($data);
        Audit::record('Ubah kegiatan', 'kegiatan:'.$activity->id, $data);

        return back()->with('success', 'Kegiatan diperbarui.');
    }

    public function activityTime(Request $request, Period $period, Activity $activity): RedirectResponse
    {
        abort_unless($activity->period_id === $period->id, 404);
        if ($activity->followedPrayer() !== null) {
            throw ValidationException::withMessages(['opens_at' => 'Jam kegiatan ini mengikuti salat '.$activity->followedPrayer().'. Ubah jam pada salat tersebut.']);
        }
        $data = $request->validate(['opens_at' => 'present|nullable|date_format:H:i']);
        DB::transaction(function () use ($activity, $data) {
            $activity = Activity::lockForUpdate()->findOrFail($activity->id);
            $before = $activity->opens_at;
            $activity->update($data);
            Audit::record('Ubah jam kegiatan', 'kegiatan:'.$activity->id, ['before' => $before, 'after' => $activity->opens_at]);
        });

        return back()->with('success', 'Jam buka pengisian diperbarui.');
    }

    public function enroll(Request $request, Period $period)
    {
        $data = $request->validate(['mode' => 'required|in:all,class,individual', 'class_id' => 'required_if:mode,class|nullable|exists:school_classes,id', 'student_ids' => 'required_if:mode,individual|array', 'student_ids.*' => 'exists:students,id']);
        $students = Student::where('active', true);
        if ($data['mode'] === 'class') {
            $students->where('class_id', $data['class_id']);
        }
        if ($data['mode'] === 'individual') {
            $students->whereIn('id', $data['student_ids']);
        }
        if ($period->end_date->lt(today())) {
            throw ValidationException::withMessages(['mode' => 'Periode sudah berakhir.']);
        }
        foreach ($students->get() as $s) {
            Enrollment::firstOrCreate(['period_id' => $period->id, 'student_id' => $s->id], ['joined_on' => $period->start_date->max(today())]);
        }
        Audit::record('Tambah peserta', 'periode:'.$period->id, $data);

        return back()->with('success', 'Peserta ditambahkan sejak tanggal bergabung.');
    }

    public function leave(Request $request, Enrollment $enrollment)
    {
        app(JournalService::class)->materialize();
        $enrollment->update(['left_on' => today()]);
        Audit::record('Keluarkan peserta', 'peserta:'.$enrollment->id);

        return back()->with('success', 'Kewajiban berhenti sejak hari ini. Riwayat tetap disimpan.');
    }

    public function import(Request $request)
    {
        $request->validate(['file' => 'required|file|mimes:xlsx|max:5120']);
        $zip = new \ZipArchive;
        $zip->open($request->file('file')->getRealPath());
        $total = 0;
        for ($i = 0; $i < $zip->numFiles; $i++) {
            $total += $zip->statIndex($i)['size'];
        } $zip->close();
        if ($total > 25000000) {
            throw ValidationException::withMessages(['file' => 'Isi Excel terlalu besar.']);
        }
        try {
            $reader = IOFactory::createReader('Xlsx');
            $reader->setReadDataOnly(true);
            $rows = $reader->load($request->file('file')->getRealPath())->getActiveSheet()->toArray(null, false, false, false);
        } catch (\Throwable $e) {
            throw ValidationException::withMessages(['file' => 'File Excel tidak dapat dibaca.']);
        }
        if (count($rows) > 1001) {
            throw ValidationException::withMessages(['file' => 'Maksimal 1.000 baris per impor.']);
        }
        $header = array_shift($rows);
        if (array_slice($header, 0, 5) !== ['nis', 'nama', 'tanggal_lahir', 'kelas', 'halaqoh']) {
            throw ValidationException::withMessages(['file' => 'Kolom wajib: nis, nama, tanggal_lahir, kelas, halaqoh. Tanggal gunakan teks YYYY-MM-DD.']);
        }
        DB::transaction(function () use ($rows) {
            foreach ($rows as $i => $row) {
                if (! array_filter($row, fn ($v) => $v !== null && $v !== '')) {
                    continue;
                }
                [$nis,$name,$birth,$className,$halaqahName] = array_pad($row, 5, null);
                $class = SchoolClass::where('name', $className)->first();
                $halaqah = Halaqah::where('name', $halaqahName)->first();
                $existing = Student::where('nis', (string) $nis)->first();
                $data = ['nis' => (string) $nis, 'name' => $name, 'birth_date' => $birth, 'class_id' => $class?->id, 'halaqah_id' => $halaqah?->id, 'active' => true];
                $v = Validator::make($data, $this->studentRules($existing));
                if ($v->fails()) {
                    throw ValidationException::withMessages(['file' => 'Baris '.($i + 2).': '.implode(' ', $v->errors()->all())]);
                }
                app(StudentService::class)->save($v->validated(), $existing);
            }
        });

        return back()->with('success', 'Impor selesai. Seluruh baris telah divalidasi dan disimpan.');
    }
}
