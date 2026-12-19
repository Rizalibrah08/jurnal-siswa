$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
$env:PHP_INI_SCAN_DIR = Join-Path $PSScriptRoot 'tools/php-conf'
docker compose up -d db
if ($LASTEXITCODE -ne 0) { throw 'PostgreSQL gagal dijalankan. Pastikan Docker Desktop aktif.' }
$localArtisan = Join-Path $PSScriptRoot 'artisan'
$localScheduler = Get-CimInstance Win32_Process -Filter "Name = 'php.exe'" | Where-Object {
    $_.CommandLine -match [regex]::Escape($localArtisan) -and $_.CommandLine -match 'schedule:work'
}
$ownsScheduler = $false
if (-not $localScheduler) {
    $localScheduler = Start-Process -FilePath (Get-Command php).Source `
        -ArgumentList @(('"' + $localArtisan + '"'), 'schedule:work') `
        -WorkingDirectory $PSScriptRoot -WindowStyle Hidden -PassThru `
        -RedirectStandardOutput (Join-Path $PSScriptRoot 'storage/logs/scheduler-local.log') `
        -RedirectStandardError (Join-Path $PSScriptRoot 'storage/logs/scheduler-local-error.log')
    $ownsScheduler = $true
}
try {
    php artisan serve --host=127.0.0.1 --port=8000
} finally {
    if ($ownsScheduler -and -not $localScheduler.HasExited) {
        Stop-Process -InputObject $localScheduler
    }
}
