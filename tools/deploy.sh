#!/usr/bin/env bash
# Run by GitHub Actions over SSH, as the application user.
set -Eeuo pipefail
umask 0027

root="${1:?Deployment root required}"
release_id="${2:?Release ID required}"
archive="${3:?Archive required}"
health_url="${4:?HTTPS health URL required}"
[[ "$root" =~ ^/[a-zA-Z0-9/_-]+$ && "$root" != / ]]
[[ "$release_id" =~ ^[a-f0-9]{40}-[0-9]+-[0-9]+$ ]]
[[ "$archive" == "/tmp/jurnal-${release_id}.tar.gz" ]]
[[ "$health_url" == https://* ]]
root="${root%/}"
runtime="${5:-native}"
if [[ "$runtime" == docker ]]; then
    compose=(docker compose --env-file "$root/shared/.env" -f "$root/runtime/compose.yaml")
    # Docker must not consume the remaining deployment script from SSH stdin.
    php() { "${compose[@]}" exec -T --interactive=false --user "$(id -u):$(id -g)" -w "$PWD" app php "$@" < /dev/null; }
    composer() { "${compose[@]}" exec -T --interactive=false --user "$(id -u):$(id -g)" -w "$PWD" app composer "$@" < /dev/null; }
elif [[ "$runtime" != native ]]; then
    echo 'Unsupported deployment runtime.' >&2
    exit 1
fi
test -d "$root/releases"
test -f "$root/shared/.env"
test -d "$root/shared/storage"
test -f "$archive"

# A second lock also protects against deployments started outside Actions.
exec 9> "$root/.deploy.lock"
flock -w 300 9
release="$root/releases/$release_id"
previous=''
if [[ -e "$root/current" && ! -L "$root/current" ]]; then
    echo 'current must be a symlink, not an existing application directory.' >&2
    exit 1
fi
if [[ -L "$root/current" ]]; then
    previous="$(readlink -f "$root/current")"
    test -d "$previous"
fi
switched=false
finish() {
    status=$?
    trap - EXIT
    if [[ "$status" -ne 0 && "$switched" == true ]]; then
        if [[ -n "$previous" && -d "$previous" ]]; then
            ln -s "$previous" "$root/.rollback-$release_id"
            mv -Tf "$root/.rollback-$release_id" "$root/current"
            (cd "$previous" && php artisan queue:restart --no-interaction) || true
            if [[ "$runtime" == docker ]]; then
                "${compose[@]}" restart scheduler < /dev/null || true
            fi
            echo "Application reverted to $previous; database migrations are NOT reverted." >&2
        else
            rm -f "$root/current"
            echo 'First deployment failed; no previous release is available.' >&2
        fi
    fi
    rm -f "$archive"
    exit "$status"
}
trap finish EXIT

mkdir "$release"
tar -xzf "$archive" -C "$release" --no-same-owner
cd "$release"
test -f vendor/autoload.php
test -f public/build/manifest.json
test ! -e public/hot
test ! -e .env
ln -s "$root/shared/.env" .env
# Only the fresh release's empty storage skeleton is removed, never shared data.
rm -rf -- "$release/storage"
ln -s "$root/shared/storage" storage
mkdir -p bootstrap/cache
chmod -R g+rX "$release"
chmod -R ug+rwX bootstrap/cache "$root/shared/storage"

php artisan env --no-interaction | grep -q 'production'
php -r 'require "vendor/autoload.php"; $app = require "bootstrap/app.php"; $app->make(Illuminate\Contracts\Console\Kernel::class)->bootstrap(); if (config("app.debug") || !config("app.key")) { fwrite(STDERR, "Set APP_DEBUG=false and a permanent APP_KEY before deployment.\n"); exit(1); }'
composer check-platform-reqs --no-dev
# Migrations must remain compatible with the previous application release.
php artisan migrate --force --no-interaction
php artisan optimize --no-interaction

ln -s "$release" "$root/.current-$release_id"
mv -Tf "$root/.current-$release_id" "$root/current"
switched=true

# Restart long-running queue workers if used; the application itself uses PHP-FPM.
php artisan queue:restart --no-interaction
if [[ "$runtime" == docker ]]; then
    "${compose[@]}" --profile scheduler up -d scheduler < /dev/null
    "${compose[@]}" restart scheduler < /dev/null
fi
curl --fail --silent --show-error --output /dev/null \
    --proto '=https' --connect-timeout 10 --max-time 20 \
    --retry 5 --retry-delay 3 --retry-all-errors \
    --header 'Cache-Control: no-cache' "$health_url"
echo "Deployment successful: $release_id"
