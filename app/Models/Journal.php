<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Journal extends Model
{
    protected $guarded = ['id'];

    protected $hidden = ['photo_path'];

    protected function casts(): array
    {
        return ['is_haid' => 'boolean', 'date' => 'date', 'answers' => 'array', 'photo_evidence' => 'boolean', 'reopened_until' => 'datetime', 'submitted_at' => 'datetime', 'reviewed_at' => 'datetime', 'auto_reviewed_at' => 'datetime', 'photo_purged_at' => 'datetime'];
    }

    public function student()
    {
        return $this->belongsTo(Student::class);
    }

    public function period()
    {
        return $this->belongsTo(Period::class);
    }

    public function placement()
    {
        return $this->belongsTo(Placement::class);
    }

    public function activities()
    {
        return $this->period->activities->filter(fn ($a) => in_array($this->date->dayOfWeekIso, $a->weekdays));
    }

    public function editable(): bool
    {
        if ($this->date->gt(today())) {
            return false;
        }

        return now()->lt($this->reopened_until ?? $this->date->copy()->setTime(23, 59));
    }

    public function exempts(Activity $activity): bool
    {
        return $this->is_haid && $activity->category === 'Shalat';
    }

    public function needsPhoto(): bool
    {
        return $this->activities()->contains(fn ($a) => $a->category === 'Murojaah' && ($this->answers[$a->id] ?? null) === true);
    }

    public function complete(): bool
    {
        return $this->missingFields() === [];
    }

    /** @return array<string, string> */
    public function missingFields(): array
    {
        $missing = [];
        $activities = $this->activities();
        if ($activities->isEmpty() || ! $activities->every(fn ($activity) => $this->exempts($activity) || is_bool($this->answers[$activity->id] ?? null))) {
            $missing['answers'] = 'Masih ada kegiatan yang belum dijawab.';
        }
        if ($this->needsPhoto() && ! $this->photo_evidence) {
            $missing['photo'] = 'Foto murojaah belum diunggah.';
        }
        if (blank($this->testimony)) {
            $missing['testimony'] = 'Testimoni wali belum diisi.';
        }
        if (blank($this->suggestion)) {
            $missing['suggestion'] = 'Saran belum diisi.';
        }

        return $missing;
    }

    public function label(): string
    {
        if ($this->status === 'reviewed' && $this->auto_reviewed_at) {
            return 'Disetujui otomatis';
        }

        return ['draft' => 'Belum dikirim', 'pending' => 'Menunggu tinjauan', 'reviewed' => 'Sudah ditinjau', 'correction' => 'Perlu koreksi'][$this->status];
    }
}
