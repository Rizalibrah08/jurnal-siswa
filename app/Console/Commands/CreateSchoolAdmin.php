<?php

namespace App\Console\Commands;

use App\Models\User;
use Illuminate\Console\Command;
use Illuminate\Support\Facades\Validator;
use Illuminate\Support\Str;
use Illuminate\Validation\Rules\Password;

class CreateSchoolAdmin extends Command
{
    protected $signature = 'jurnal:admin {username} {--name=Admin Sekolah}';

    protected $description = 'Buat admin sekolah tanpa akun/password contoh';

    public function handle(): int
    {
        $username = $this->argument('username');
        if (User::where('username', $username)->exists()) {
            $this->error('Username sudah dipakai.');

            return self::FAILURE;
        }
        $password = $this->secret('Password admin (minimal 10 karakter, huruf dan angka)');
        $validator = Validator::make(['username' => $username, 'password' => $password], ['username' => 'required|alpha_dash|max:80', 'password' => ['required', Password::min(10)->letters()->numbers()]]);
        if ($validator->fails()) {
            $this->error($validator->errors()->first());

            return self::FAILURE;
        }
        User::create(['username' => $username, 'name' => $this->option('name'), 'email' => Str::uuid().'@internal.local', 'password' => $password, 'roles' => ['admin'], 'must_change_password' => true]);
        $this->info('Admin dibuat. Wajib mengganti password saat pertama masuk.');

        return self::SUCCESS;
    }
}
