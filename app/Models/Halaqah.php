<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Builder;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

class Halaqah extends Model
{
    protected $guarded = ['id'];

    public function musyrif()
    {
        return $this->belongsTo(User::class, 'musyrif_id');
    }

    public function secondMusyrif(): BelongsTo
    {
        return $this->belongsTo(User::class, 'second_musyrif_id');
    }

    public function scopeAssignedTo(Builder $query, int $userId): void
    {
        $query->where(fn (Builder $assigned) => $assigned->where('musyrif_id', $userId)->orWhere('second_musyrif_id', $userId));
    }
}
