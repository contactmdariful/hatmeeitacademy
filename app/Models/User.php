<?php

namespace App\Models;

use Illuminate\Foundation\Auth\User as Authenticatable;

/** Maps the imported Supabase auth.users (uuid ids preserved). */
class User extends Authenticatable
{
    public $incrementing = false;
    protected $keyType = 'string';
    protected $guarded = [];
    protected $hidden = ['password', 'remember_token'];

    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'banned_until' => 'datetime',
            'raw_user_meta_data' => 'array',
            'raw_app_meta_data' => 'array',
        ];
    }
}
