<?php

namespace App\Http\Controllers;

use App\Models\Audit;
use App\Models\SchoolSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Symfony\Component\HttpFoundation\BinaryFileResponse;

class SchoolBrandingController extends Controller
{
    public function show(): BinaryFileResponse
    {
        $path = SchoolSetting::find(1)?->logo_path;
        abort_unless($path && Storage::disk('local')->exists($path), 404);

        return response()->file(Storage::disk('local')->path($path), ['Content-Type' => 'image/png', 'X-Content-Type-Options' => 'nosniff']);
    }

    public function upload(Request $request): RedirectResponse
    {
        $request->validate(['logo' => 'required|file|mimes:png,jpg,jpeg,webp|max:2048']);
        $file = $request->file('logo');
        $info = @getimagesize($file->getRealPath());
        if (! $info || $info[0] * $info[1] > 16000000) {
            throw ValidationException::withMessages(['logo' => 'Gambar tidak valid atau resolusinya terlalu besar.']);
        }
        abort_unless(extension_loaded('gd'), 503, 'Pemroses gambar belum tersedia.');
        $image = @imagecreatefromstring(file_get_contents($file->getRealPath()));
        if (! $image) {
            throw ValidationException::withMessages(['logo' => 'Logo tidak dapat dibaca.']);
        }
        imagesavealpha($image, true);
        ob_start();
        imagepng($image);
        $bytes = ob_get_clean();
        $path = 'branding/'.Str::uuid().'.png';
        try {
            DB::transaction(function () use ($path, $bytes): void {
                SchoolSetting::firstOrCreate(['id' => 1]);
                $setting = SchoolSetting::lockForUpdate()->findOrFail(1);
                abort_unless(Storage::disk('local')->put($path, $bytes), 503, 'Logo belum tersimpan. Coba lagi.');
                $old = $setting->logo_path;
                $setting->update(['logo_path' => $path]);
                Audit::record('Ubah logo sekolah', 'pengaturan:sekolah');
                if ($old) {
                    DB::afterCommit(fn () => Storage::disk('local')->delete($old));
                }
            });
        } catch (\Throwable $e) {
            Storage::disk('local')->delete($path);
            throw $e;
        }

        return back()->with('success', 'Logo sekolah berhasil diperbarui.');
    }

    public function reset(): RedirectResponse
    {
        DB::transaction(function (): void {
            $setting = SchoolSetting::lockForUpdate()->find(1);
            if (! $setting?->logo_path) {
                return;
            }
            $old = $setting->logo_path;
            $setting->update(['logo_path' => null]);
            DB::afterCommit(fn () => Storage::disk('local')->delete($old));
            Audit::record('Gunakan logo bawaan', 'pengaturan:sekolah');
        });

        return back()->with('success', 'Logo bawaan digunakan kembali.');
    }
}
