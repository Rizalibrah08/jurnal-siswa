<?php

use App\Services\JournalService;
use App\Services\PhotoRetentionService;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Schedule;

Artisan::command('jurnal:retensi', function (PhotoRetentionService $service) {
    $this->info('Foto dihapus: '.$service->run());
})->purpose('Pemberitahuan H-7 dan hapus foto sesuai retensi tanpa backup');
Artisan::command('jurnal:siapkan', function (JournalService $service) {
    $service->materialize();
    $this->info('Jurnal peserta disiapkan.');
});
Schedule::command('jurnal:retensi')->dailyAt('01:00')->withoutOverlapping();
Schedule::command('jurnal:siapkan')->dailyAt('00:01')->withoutOverlapping();
