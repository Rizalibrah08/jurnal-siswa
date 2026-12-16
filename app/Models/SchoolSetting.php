<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class SchoolSetting extends Model
{
    protected $fillable = ['id', 'logo_path'];

    public static function logoUrl(): ?string
    {
        $path = static::find(1)?->logo_path;

        return $path ? '/logo-sekolah?v='.sha1($path) : null;
    }
}
