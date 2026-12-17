$ErrorActionPreference = 'Stop'
Set-Location (Resolve-Path (Join-Path $PSScriptRoot '../..'))
if (Test-Path -LiteralPath 'bootstrap/cache/config.php') {
    throw 'Browser tests require uncached configuration so the test database override is respected.'
}
$env:APP_ENV = 'testing'
$env:APP_URL = 'http://127.0.0.1:8001'
$env:DB_DATABASE = 'jurnal_santri_browser_test'
$env:SESSION_DRIVER = 'database'
$env:SESSION_COOKIE = 'jurnal_browser_test_session'
$env:CACHE_STORE = 'database'
$env:PHP_INI_SCAN_DIR = Join-Path $PWD 'tools/php-conf'

$databaseExists = docker compose exec -T db psql -U jurnal -d postgres -tAc "SELECT 1 FROM pg_database WHERE datname = 'jurnal_santri_browser_test'"
if ($LASTEXITCODE -ne 0) { throw 'Could not inspect the browser test database.' }
if (($databaseExists | Out-String).Trim() -ne '1') {
    docker compose exec -T db createdb -U jurnal jurnal_santri_browser_test
    if ($LASTEXITCODE -ne 0) { throw 'Could not create the browser test database.' }
}
php tests/browser/check-database.php
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
php artisan migrate:fresh --seed --no-interaction
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
php artisan serve --host=127.0.0.1 --port=8001
