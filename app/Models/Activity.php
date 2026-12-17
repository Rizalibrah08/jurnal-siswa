<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Activity extends Model
{
    public const DEFAULT_OPENING_TIMES = ['Subuh' => '04:00', 'Dzuhur' => '11:30', 'Asar' => '15:00', 'Maghrib' => '18:00', 'Isya' => '19:00'];

    protected $guarded = ['id'];

    protected function casts(): array
    {
        return ['weekdays' => 'array'];
    }

    public function availableFor(Journal $journal): bool
    {
        $source = $this->openingActivityFor($journal->period);

        return $source !== null && ($source->opens_at === null || now()->gte($journal->date->copy()->setTimeFromTimeString($source->opens_at)));
    }

    public function followedPrayer(): ?string
    {
        if ($this->category !== 'Murojaah') {
            return null;
        }

        return match ($this->name) {
            'Bakda Subuh' => 'Subuh',
            'Bakda Maghrib', 'Bakda Magrib' => 'Maghrib',
            default => null,
        };
    }

    public function openingActivityFor(Period $period): ?self
    {
        $prayer = $this->followedPrayer();

        return $prayer === null ? $this : $period->activities->first(fn (self $activity) => $activity->category === 'Shalat' && $activity->name === $prayer);
    }
}
