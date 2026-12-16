<?php

namespace App\Services;

use App\Models\Audit;
use App\Models\Journal;
use App\Models\Notice;
use App\Models\Period;
use App\Models\User;
use Illuminate\Support\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;

class PhotoRetentionService
{
    public function run(): int
    {
        $deleted = 0;
        foreach (Period::all() as $p) {
            $expires = $p->end_date->copy()->addDays($p->retention_days)->startOfDay();
            $prefix = 'retention:'.$p->id.':'.$expires->toDateString().':';
            $warnedAt = Notice::where('key', 'like', $prefix.'%')->min('created_at');
            $deleteAfter = $expires->copy()->max($warnedAt ? Carbon::parse($warnedAt)->addDays(7) : now()->addDays(7));
            if (now()->gte($expires->copy()->subDays(7))) {
                foreach (User::whereJsonContains('roles', 'admin')->get() as $admin) {
                    Notice::firstOrCreate(['key' => $prefix.$admin->id], ['user_id' => $admin->id, 'message' => 'Foto periode '.$p->name.' akan dihapus paling cepat '.$deleteAfter->format('d/m/Y').'. Unduh ZIP sebelum tanggal tersebut.', 'url' => '/laporan?period_id='.$p->id]);
                }
            }
            if (! $warnedAt || now()->lt($deleteAfter)) {
                continue;
            }
            foreach (Journal::where('period_id', $p->id)->whereNotNull('photo_path')->get() as $j) {
                DB::transaction(function () use ($j, &$deleted) {
                    $locked = Journal::lockForUpdate()->findOrFail($j->id);
                    if (! $locked->photo_path) {
                        return;
                    }
                    // No backup is taken, per explicit user decision. Preserve historical evidence status.
                    if (Storage::disk('local')->exists($locked->photo_path) && ! Storage::disk('local')->delete($locked->photo_path)) {
                        return;
                    }
                    $locked->update(['photo_path' => null, 'photo_purged_at' => now(), 'version' => $locked->version + 1]);
                    Audit::record('Hapus foto sesuai retensi', 'jurnal:'.$locked->id);
                    $deleted++;
                });
            }
        }

        return $deleted;
    }
}
