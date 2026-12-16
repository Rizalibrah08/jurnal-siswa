<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Halaqah extends Model
{
    protected $guarded = ['id'];

    public function musyrif()
    {
        return $this->belongsTo(User::class, 'musyrif_id');
    }
}
