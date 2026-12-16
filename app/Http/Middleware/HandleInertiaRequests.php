<?php

namespace App\Http\Middleware;

use App\Models\Notice;
use App\Models\SchoolSetting;
use Illuminate\Http\Request;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    public function share(Request $request): array
    {
        return [...parent::share($request),
            'school' => ['logo_url' => SchoolSetting::logoUrl()],
            'auth' => ['user' => $request->user()?->only('id', 'name', 'username', 'roles', 'must_change_password'), 'role' => $request->session()->get('role', $request->user()?->roles[0] ?? null)],
            'flash' => fn () => ['success' => $request->session()->get('success'), 'error' => $request->session()->get('error'), 'temporary_password' => $request->session()->get('temporary_password')],
            'notices' => fn () => $request->user() ? Notice::where('user_id', $request->user()->id)->whereNull('read_at')->latest()->limit(20)->get() : [],
            'today' => today()->toDateString(), 'today_label' => today()->translatedFormat('l, d F Y'),
        ];
    }
}
