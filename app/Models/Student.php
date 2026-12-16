<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class Student extends Model
{
    protected $guarded = ['id'];

    protected $hidden = ['birth_date'];

    protected function casts(): array
    {
        return ['birth_date' => 'date', 'active' => 'boolean'];
    }

    public function user()
    {
        return $this->belongsTo(User::class);
    }

    public function schoolClass()
    {
        return $this->belongsTo(SchoolClass::class, 'class_id');
    }

    public function halaqah()
    {
        return $this->belongsTo(Halaqah::class);
    }

    public function placements()
    {
        return $this->hasMany(Placement::class);
    }
}
