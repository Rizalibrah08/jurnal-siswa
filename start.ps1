$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:PHP_INI_SCAN_DIR = Join-Path $PSScriptRoot 'tools/php-conf'
docker compose up -d db
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL gagal dijalankan. Pastikan Docker Desktop aktif.' }
php artisan serve --host=127.0.0.1 --port=8000
