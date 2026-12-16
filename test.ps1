$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:PHP_INI_SCAN_DIR = Join-Path $PSScriptRoot 'tools/php-conf'
php artisan test
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
npm run build
if ($LASTEXITCODE -ne 0) { exit $LASTEXITCODE }
