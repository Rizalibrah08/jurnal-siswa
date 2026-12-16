# Pemasangan pada VPS Sumopod

Panduan ini tidak menjalankan perubahan pada VPS. Gunakan Linux, Nginx, PHP-FPM 8.3+ dan PostgreSQL 17. Arahkan domain milik sekolah ke IP VPS, lalu pasang sertifikat HTTPS.

## Konfigurasi aplikasi

Unggah source `aplikasi/` ke misalnya `/var/www/jurnal-santri`. Document root Nginx wajib `/var/www/jurnal-santri/public`, bukan root repository. Folder `storage/app/private` tidak boleh disajikan sebagai file publik; jangan membuat tautan publik untuk foto.

Pasang ekstensi PHP: `pgsql`, `pdo_pgsql`, `gd`, `mbstring`, `fileinfo`, `zip`, `xml`, `curl`, `bcmath`. Pasang Composer dan Node.js untuk build. Gunakan user OS khusus aplikasi.

```sh
composer install --no-dev --optimize-autoloader
npm ci
npm run build
cp .env.example .env
```

Isi `.env` secara privat:

```dotenv
APP_ENV=production
APP_DEBUG=false
APP_URL=https://DOMAIN-SEKOLAH
APP_LOCALE=id
DB_CONNECTION=pgsql
DB_HOST=127.0.0.1
DB_PORT=5432
DB_DATABASE=jurnal_santri
DB_USERNAME=jurnal
DB_PASSWORD=PASSWORD-DATABASE-SENDIRI
SESSION_DRIVER=database
SESSION_SECURE_COOKIE=true
SESSION_HTTP_ONLY=true
SESSION_SAME_SITE=lax
LOG_LEVEL=warning
```

Database PostgreSQL dan user dibuat dengan hak hanya pada database aplikasi; jangan membuka port database ke internet. Compose yang disediakan untuk lokal memakai port 55432 dan bind 127.0.0.1. Gunakan volume persisten apabila database produksi juga memakai Docker.

```sh
php artisan key:generate
php artisan migrate --force
php artisan jurnal:admin admin-sekolah --name="Admin Sekolah"
php artisan optimize
```

Jangan menjalankan seeder demo pada produksi. Jaga `APP_KEY` tetap sama antar-rilis. Berikan hak tulis kepada user PHP-FPM pada `storage/` dan `bootstrap/cache/`; source lain cukup hak baca. Atur `upload_max_filesize=6M`, `post_max_size=8M` pada PHP dan `client_max_body_size 8m` pada Nginx, agar aplikasi dapat memberikan validasi batas foto 5 MB.

## Nginx

Contoh bagian server HTTPS, sesuaikan domain, sertifikat dan socket PHP:

```nginx
root /var/www/jurnal-santri/public;
index index.php;
client_max_body_size 8m;
location / { try_files $uri $uri/ /index.php?$query_string; }
location ~ ^/index\.php(/|$) {
    include fastcgi_params;
    fastcgi_pass unix:/run/php/php8.4-fpm.sock;
    fastcgi_param SCRIPT_FILENAME $realpath_root$fastcgi_script_name;
}
location ~ \.php$ { return 404; }
location ~ /\.(?!well-known).* { deny all; }
```

## Scheduler

Tambahkan cron milik user aplikasi:

```cron
* * * * * cd /var/www/jurnal-santri && php artisan schedule:run >> /dev/null 2>&1
```

`jurnal:retensi` berjalan setiap 01.00 WIB: peringatan H-7 dan penghapusan foto lewat masa simpan. Tidak membuat backup foto. `jurnal:siapkan` berjalan 00.01 WIB. Jadwal menggunakan `Asia/Jakarta` dari konfigurasi aplikasi. Verifikasi dengan `php artisan schedule:list`.

## Verifikasi sebelum digunakan sekolah

Masuk sebagai admin, buat akun petugas serta kelas/halaqoh, impor santri, buat periode mendatang, atur agenda dan peserta. Uji satu wali dan dua petugas dengan pembatasan berbeda. Uji unggahan/akses foto privat, PDF/Excel/ZIP, jurnal terkunci dan pembukaan ulang. Pastikan peringatan/retensi berjalan pada lingkungan uji sebelum digunakan pada foto sekolah.

Pastikan HTTPS, cookie secure, penyimpanan persisten dan kapasitas disk sudah aktif. Uji beban pada VPS sesuai kapasitas sekolah. Kredensial dan akses VPS belum diberikan dalam percakapan; pemasangan aktual belum dilakukan.
