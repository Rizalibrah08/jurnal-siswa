<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;

class EnsureAccountReady
{
    public function handle(Request $request, Closure $next)
    {
        abort_unless($request->user()->active, 403, 'Akun dinonaktifkan.');
        if ($request->user()->must_change_password && ! $request->is('akun*', 'keluar')) {
            return redirect('/akun');
        }

        return $next($request);
    }
}
