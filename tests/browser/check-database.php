<?php

use Illuminate\Contracts\Console\Kernel;
use Illuminate\Support\Facades\DB;

require __DIR__.'/../../vendor/autoload.php';
$app = require __DIR__.'/../../bootstrap/app.php';
$app->make(Kernel::class)->bootstrap();

$connection = DB::connection();
if ($connection->getDriverName() !== 'pgsql'
    || ! in_array($connection->getConfig('host'), ['127.0.0.1', 'localhost'], true)
    || (int) $connection->getConfig('port') !== 55432
    || $connection->selectOne('SELECT current_database() AS name')->name !== 'jurnal_santri_browser_test') {
    throw new RuntimeException('Refusing to reset a database outside the isolated local browser test database.');
}
