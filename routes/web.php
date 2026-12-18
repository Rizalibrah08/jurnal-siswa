<?php

use App\Http\Controllers\AdminController;
use App\Http\Controllers\AuthController;
use App\Http\Controllers\ExportController;
use App\Http\Controllers\JournalController;
use App\Http\Controllers\SchoolBrandingController;
use App\Http\Middleware\EnsureAdmin;
use App\Models\Notice;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Route;

Route::get('/', fn () => redirect(auth()->check() ? '/beranda' : '/masuk'));
Route::get('/masuk', [AuthController::class, 'show'])->name('login');
Route::get('/logo-sekolah', [SchoolBrandingController::class, 'show']);
Route::get('/masuk/petugas', [AuthController::class, 'show'])->name('login.staff');
Route::post('/masuk', [AuthController::class, 'login'])->middleware('throttle:20,1');
Route::middleware(['auth', 'ready'])->group(function () {
    Route::post('/keluar', [AuthController::class, 'logout']);
    Route::post('/peran', [AuthController::class, 'role']);
    Route::get('/akun', [AuthController::class, 'account']);
    Route::post('/akun/password', [AuthController::class, 'password']);
    Route::get('/beranda', [JournalController::class, 'index']);
    Route::get('/jurnal', [JournalController::class, 'index']);
    Route::get('/laporan', [JournalController::class, 'index']);
    Route::get('/laporan/{journal}', [JournalController::class, 'report']);
    Route::get('/jurnal/{journal}', [JournalController::class, 'show']);
    Route::get('/jurnal/{journal}/jadwal', [JournalController::class, 'availability']);
    Route::patch('/jurnal/{journal}', [JournalController::class, 'save']);
    Route::post('/jurnal/{journal}/kirim', [JournalController::class, 'send']);
    Route::post('/jurnal/{journal}/foto', [JournalController::class, 'photo']);
    Route::get('/jurnal/{journal}/foto', [JournalController::class, 'viewPhoto']);
    Route::post('/jurnal/{journal}/tinjau', [JournalController::class, 'review']);
    Route::post('/jurnal/{journal}/buka', [JournalController::class, 'reopen']);
    Route::get('/ekspor/{format}', [ExportController::class, 'download']);
    Route::post('/notifikasi/{notice}/baca', function (Request $r, Notice $notice) {
        abort_unless($notice->user_id === $r->user()->id, 403);
        $notice->update(['read_at' => now()]);

        return back();
    });
    Route::prefix('admin')->middleware(EnsureAdmin::class)->group(function () {
        Route::post('/logo', [SchoolBrandingController::class, 'upload']);
        Route::delete('/logo', [SchoolBrandingController::class, 'reset']);
        Route::get('/{section?}', [AdminController::class, 'index']);
        Route::post('/murid', [AdminController::class, 'student']);
        Route::put('/murid/{student}', [AdminController::class, 'student']);
        Route::post('/petugas', [AdminController::class, 'staff']);
        Route::put('/petugas/{user}', [AdminController::class, 'updateStaff']);
        Route::post('/petugas/{user}/reset', [AdminController::class, 'reset']);
        Route::post('/kelompok', [AdminController::class, 'group']);
        Route::put('/kelompok/{kind}/{id}', [AdminController::class, 'assign']);
        Route::delete('/kelompok/{kind}/{id}', [AdminController::class, 'deleteGroup']);
        Route::post('/kelompok/{kind}/{id}/pindah', [AdminController::class, 'transferGroup']);
        Route::post('/periode', [AdminController::class, 'period']);
        Route::put('/periode/{period}/retensi', [AdminController::class, 'retention']);
        Route::post('/periode/{period}/kegiatan', [AdminController::class, 'activity']);
        Route::delete('/periode/{period}/kegiatan/{activity}', [AdminController::class, 'removeActivity']);
        Route::put('/periode/{period}/kegiatan/{activity}', [AdminController::class, 'updateActivity']);
        Route::put('/periode/{period}/kegiatan/{activity}/jam', [AdminController::class, 'activityTime']);
        Route::post('/periode/{period}/peserta', [AdminController::class, 'enroll']);
        Route::post('/peserta/{enrollment}/keluar', [AdminController::class, 'leave']);
        Route::post('/impor', [AdminController::class, 'import']);
    });
});
