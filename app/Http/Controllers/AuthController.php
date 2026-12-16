<?php

namespace App\Http\Controllers;

use App\Models\Audit;
use App\Models\SchoolClass;
use App\Models\Student;
use App\Models\User;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\RateLimiter;
use Illuminate\Validation\Rules\Password;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;

class AuthController extends Controller
{
    public function show(Request $request)
    {
        if (auth()->check()) {
            return redirect('/beranda');
        }

        $staff = $request->is('masuk/petugas');

        return Inertia::render('Login', [
            'audience' => $staff ? 'petugas' : 'wali',
            'classes' => $staff ? [] : SchoolClass::orderBy('name')->get(['id', 'name']),
            'students' => $staff ? [] : Student::where('active', true)->orderBy('name')->get(['id', 'name', 'class_id']),
        ]);
    }

    public function login(Request $request)
    {
        $data = $request->validate(['password' => 'required|string|max:200', 'username' => 'nullable|string|max:100', 'class_id' => 'nullable|integer', 'student_id' => 'nullable|integer']);
        $key = 'login:'.hash('sha256', $request->ip().'|'.($data['username'] ?? $data['student_id'] ?? ''));
        if (RateLimiter::tooManyAttempts($key, 5)) {
            throw ValidationException::withMessages(['password' => 'Terlalu banyak percobaan. Coba lagi dalam satu menit.']);
        }
        RateLimiter::hit($key, 60);
        if (! empty($data['username'])) {
            $user = User::where('username', $data['username'])->where('active', true)->first();
            if ($user?->hasRole('wali')) {
                $user = null;
            }
        } else {
            $user = Student::whereKey($data['student_id'] ?? 0)->where('class_id', $data['class_id'] ?? 0)->where('active', true)->first()?->user;
        }
        if (! $user || ! Hash::check($data['password'], $user->password)) {
            throw ValidationException::withMessages(['password' => 'Data masuk tidak sesuai. Periksa kembali atau hubungi admin sekolah.']);
        }
        RateLimiter::clear($key);
        Auth::login($user);
        $request->session()->regenerate();
        $request->session()->put('role', $user->roles[0]);

        return redirect($user->must_change_password ? '/akun' : '/beranda');
    }

    public function logout(Request $request)
    {
        Auth::logout();
        $request->session()->invalidate();
        $request->session()->regenerateToken();

        return redirect('/masuk');
    }

    public function role(Request $request)
    {
        $request->validate(['role' => 'required|string']);
        abort_unless($request->user()->hasRole($request->role), 403);
        $request->session()->put('role', $request->role);

        return redirect('/beranda');
    }

    public function account()
    {
        return Inertia::render('Account');
    }

    public function password(Request $request)
    {
        abort_if($request->user()->hasRole('wali'), 403);
        $data = $request->validate(['current_password' => ['required', 'current_password'], 'password' => ['required', 'confirmed', Password::min(10)->letters()->numbers()]]);
        $request->user()->update(['password' => $data['password'], 'must_change_password' => false]);
        $request->session()->regenerate();
        Audit::record('Ganti password', 'akun:'.$request->user()->id);

        return redirect('/beranda')->with('success', 'Password berhasil diganti.');
    }
}
