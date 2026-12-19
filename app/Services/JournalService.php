<?php

namespace App\Services;

use App\Models\Activity;
use App\Models\Audit;
use App\Models\Enrollment;
use App\Models\Journal;
use App\Models\Placement;
use App\Models\User;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class JournalService
{
    public function materialize(): void
    {
        $existing = Journal::get(['student_id', 'period_id', 'date'])->mapWithKeys(fn ($j) => [$j->student_id.':'.$j->period_id.':'.$j->date->toDateString() => true])->all();
        $placements = Placement::orderByDesc('starts_on')->get()->groupBy('student_id');
        $rows = [];
        foreach (Enrollment::with('period')->get() as $enrollment) {
            $period = $enrollment->period;
            $end = $period->end_date->min(today());
            if ($enrollment->left_on) {
                $end = $end->min($enrollment->left_on->copy()->subDay());
            }
            for ($day = $period->start_date->max($enrollment->joined_on)->copy(); $day->lte($end); $day->addDay()) {
                $key = $enrollment->student_id.':'.$period->id.':'.$day->toDateString();
                if (isset($existing[$key])) {
                    continue;
                }
                $placement = ($placements[$enrollment->student_id] ?? collect())->first(fn ($p) => $p->starts_on->lte($day) && (! $p->ends_on || $p->ends_on->gte($day)));
                if (! $placement) {
                    continue;
                }
                $rows[] = ['student_id' => $enrollment->student_id, 'period_id' => $period->id, 'date' => $day->toDateString(), 'placement_id' => $placement->id, 'answers' => '{}', 'created_at' => now(), 'updated_at' => now()];
            }
        }
        foreach (array_chunk($rows, 500) as $chunk) {
            Journal::insertOrIgnore($chunk);
        }
    }

    public function visible(User $user, ?string $role = null): Builder
    {
        $role ??= session('role', $user->roles[0] ?? '');
        abort_unless($user->hasRole($role), 403);
        $query = Journal::with(['student.schoolClass', 'student.halaqah', 'period.activities', 'placement.schoolClass', 'placement.halaqah'])
            ->whereExists(function ($q) {
                $q->selectRaw('1')->from('enrollments')->whereColumn('enrollments.student_id', 'journals.student_id')
                    ->whereColumn('enrollments.period_id', 'journals.period_id')->whereColumn('enrollments.joined_on', '<=', 'journals.date')
                    ->where(fn ($q) => $q->whereNull('enrollments.left_on')->orWhereColumn('enrollments.left_on', '>', 'journals.date'));
            });

        return match ($role) {
            'admin' => $query,
            'wali' => $query->whereHas('student', fn ($q) => $q->where('user_id', $user->id)),
            'musyrif' => $query->whereHas('placement.halaqah', fn ($q) => $q->assignedTo($user->id)),
            'wali_kelas' => $query->whereHas('placement.schoolClass', fn ($q) => $q->where('teacher_id', $user->id)),
            default => $query->whereRaw('1=0'),
        };
    }

    public function authorize(Journal $journal, User $user): void
    {
        abort_unless($this->visible($user)->whereKey($journal->id)->exists(), 403);
    }

    public function writable(Journal $journal, int $version): void
    {
        $enrolled = Enrollment::where('student_id', $journal->student_id)->where('period_id', $journal->period_id)->whereDate('joined_on', '<=', $journal->date)->where(fn ($q) => $q->whereNull('left_on')->orWhereDate('left_on', '>', $journal->date))->exists();
        abort_unless($enrolled && $journal->editable(), 423, 'Jurnal terkunci. Hubungi admin sekolah untuk membuka kembali.');
        abort_if($journal->version !== $version, 409, 'Data telah berubah. Muat ulang halaman sebelum melanjutkan.');
    }

    public function save(Journal $journal, array $data): Journal
    {
        return DB::transaction(function () use ($journal, $data) {
            $journal = Journal::lockForUpdate()->findOrFail($journal->id);
            $this->writable($journal, (int) $data['version']);
            $before = $journal->only(['is_haid', 'answers', 'testimony', 'suggestion', 'status']);
            if (array_key_exists('is_haid', $data)) {
                if ($data['is_haid'] && $journal->student->gender !== 'female') {
                    throw ValidationException::withMessages(['is_haid' => 'Status Haid hanya dapat diisi untuk santri perempuan.']);
                }
                $journal->is_haid = $data['is_haid'];
            }
            if (isset($data['answers'])) {
                $allowed = $journal->activities()->keyBy('id');
                foreach ($data['answers'] as $id => $value) {
                    $activity = $allowed->get((int) $id);
                    if (! $activity || ($value !== null && ! is_bool($value))) {
                        throw ValidationException::withMessages(['answers' => 'Jawaban kegiatan tidak valid.']);
                    }
                    if ($journal->exempts($activity)) {
                        throw ValidationException::withMessages(['answers' => 'Kegiatan sholat tidak dapat diisi saat status Haid aktif.']);
                    }
                    if (! $activity->availableFor($journal)) {
                        $time = $activity->openingActivityFor($journal->period)?->opens_at;
                        throw ValidationException::withMessages(['answers' => $time
                            ? $activity->name.' baru dapat diisi mulai pukul '.$time.' WIB.'
                            : 'Jadwal salat untuk '.$activity->name.' belum tersedia. Hubungi admin sekolah.']);
                    }
                }
                $answers = $journal->answers ?? [];
                foreach ($data['answers'] as $id => $value) {
                    if ($value === null) {
                        unset($answers[$id]);
                    } else {
                        $answers[$id] = $value;
                    }
                }
                $journal->answers = $answers;
            }
            foreach (['testimony', 'suggestion'] as $field) {
                if (array_key_exists($field, $data)) {
                    $journal->$field = $data[$field];
                }
            }
            if (! $journal->needsPhoto() && $journal->photo_evidence) {
                $old = $journal->photo_path;
                $journal->photo_path = null;
                $journal->photo_evidence = false;
                $journal->photo_purged_at = null;
                if ($old) {
                    DB::afterCommit(fn () => Storage::disk('local')->delete($old));
                }
            }
            if ($journal->status === 'reviewed') {
                $journal->status = 'pending';
                $journal->reviewed_at = null;
                $journal->auto_reviewed_at = null;
                $journal->reviewer_id = null;
            }
            // Edits can make an already sent report incomplete; require sending it again.
            if ($journal->status === 'pending' && ! $journal->complete()) {
                $journal->status = 'draft';
            }
            $journal->version++;
            $journal->save();
            Audit::record('Ubah jurnal', 'jurnal:'.$journal->id, ['before' => $before, 'after' => $journal->only(['is_haid', 'answers', 'testimony', 'suggestion', 'status'])]);

            return $journal;
        });
    }

    public function payload(Journal $journal): array
    {
        $journal->loadMissing(['student.schoolClass', 'student.halaqah', 'period.activities', 'placement.schoolClass', 'placement.halaqah']);

        return array_merge($journal->toArray(), [
            'missing_fields' => $journal->missingFields(),
            'date' => $journal->date->toDateString(), 'date_label' => $journal->date->translatedFormat('l, d F Y'),
            'activities' => $this->activityAvailability($journal), 'editable' => $journal->editable(), 'complete' => $journal->complete(),
            'needs_photo' => $journal->needsPhoto(), 'has_photo' => (bool) $journal->photo_path, 'label' => $journal->label(),
            'deadline' => ($journal->reopened_until ?? $journal->date->copy()->setTime(23, 59))->format('d M Y, H.i').' WIB',
        ]);
    }

    /** @return array<int, array<string, mixed>> */
    public function activityAvailability(Journal $journal): array
    {
        return $journal->activities()->map(fn (Activity $activity) => [
            ...$activity->toArray(),
            'opens_at' => $activity->openingActivityFor($journal->period)?->opens_at,
            'follows_prayer' => $activity->followedPrayer(),
            'available' => $activity->availableFor($journal),
        ])->values()->all();
    }

    /** @return array<string, mixed> */
    public function summarize(Collection $journals): array
    {
        $summary = ['total' => $journals->count(), 'complete' => 0, 'sent' => 0, 'reviewed' => 0, 'activities' => []];
        $activities = [];
        foreach ($journals as $journal) {
            $summary['complete'] += (int) $journal->complete();
            $summary['sent'] += (int) ($journal->status !== 'draft');
            $summary['reviewed'] += (int) ($journal->status === 'reviewed');
            foreach ($journal->activities() as $activity) {
                $key = $activity->category.'|'.$activity->name;
                $activities[$key] ??= ['name' => $activity->name, 'category' => $activity->category, 'total' => 0, 'done' => 0, 'not_done' => 0, 'unanswered' => 0];
                if ($journal->exempts($activity)) {
                    continue;
                }
                $activities[$key]['total']++;
                $answer = $journal->answers[$activity->id] ?? null;
                $activities[$key][$answer === null ? 'unanswered' : ($answer ? 'done' : 'not_done')]++;
            }
        }
        $summary['activities'] = array_values($activities);

        return $summary;
    }

    /** @return array<string, mixed> */
    public function summarizeStudents(Collection $journals): array
    {
        $students = [];
        $today = today();
        foreach ($journals as $journal) {
            $id = $journal->student_id;
            $students[$id] ??= ['id' => $id, 'name' => $journal->student->name, 'nis' => $journal->student->nis,
                'class_names' => [], 'halaqah_names' => [], 'total' => 0, 'complete' => 0, 'sent' => 0, 'corrections' => 0,
                'done' => 0, 'answered' => 0, 'required' => 0,
                'attention' => ['total' => 0, 'unsent' => 0, 'corrections' => 0, 'first_date' => null, 'journal_id' => null]];
            $row = &$students[$id];
            $row['total']++;
            $row['complete'] += (int) $journal->complete();
            $row['sent'] += (int) ($journal->status !== 'draft');
            $row['corrections'] += (int) ($journal->status === 'correction');
            $row['class_names'][] = $journal->placement->schoolClass->name;
            $row['halaqah_names'][] = $journal->placement->halaqah->name;
            if ($journal->date->lt($today) && in_array($journal->status, ['draft', 'correction'], true)) {
                $row['attention']['total']++;
                $row['attention'][$journal->status === 'draft' ? 'unsent' : 'corrections']++;
                $date = $journal->date->toDateString();
                if ($row['attention']['first_date'] === null || $date < $row['attention']['first_date']) {
                    $row['attention']['first_date'] = $date;
                    $row['attention']['journal_id'] = $journal->id;
                }
            }
            foreach ($journal->activities() as $activity) {
                if ($journal->exempts($activity)) {
                    continue;
                }
                $row['required']++;
                $answer = $journal->answers[$activity->id] ?? null;
                $row['answered'] += (int) ($answer !== null);
                $row['done'] += (int) ($answer === true);
            }
            unset($row);
        }
        foreach ($students as &$student) {
            $student['class_names'] = array_values(array_unique($student['class_names']));
            $student['halaqah_names'] = array_values(array_unique($student['halaqah_names']));
        }
        unset($student);
        usort($students, fn ($a, $b) => strcasecmp($a['name'], $b['name']));

        return ['students' => $students, 'date_start' => $journals->min(fn ($journal) => $journal->date->toDateString()),
            'date_end' => $journals->max(fn ($journal) => $journal->date->toDateString())];
    }
}
