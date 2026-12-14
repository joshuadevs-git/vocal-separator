<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AudioSeparation extends Model
{
    protected $fillable = [
        'uuid',
        'original_filename',
        'status',
        'progress',
        'error_message',
    ];

    protected $casts = [
        'progress' => 'integer',
    ];
}
