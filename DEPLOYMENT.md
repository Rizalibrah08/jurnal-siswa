# Pemasangan pada VPS Sumopod

Produksi sudah dipindahkan dari Instabox ke Sumopod pada 18 Desember 2026. Konfigurasi aktual memakai Docker seperti dijelaskan di bawah. Panduan instalasi native setelah bagian ini adalah alternatif; pipeline memakai PHP 8.5 dan Node.js 24.

## Produksi Sumopod

Alamat aplikasi: **https://jurnalmbsks.web.id**. VPS `MBSServe` memakai Ubuntu 24.04, IP `43.173.26.108`, 2 core dan RAM 4 GB. DNS A domain menunjuk IP tersebut dengan TTL 300 detik. SSH menggunakan user `ubuntu`, port 22, dan key khusus deployment; alias lokal administrator adalah `monitoring-santri-sumopod`.

Root deployment tetap `/data/home/jurnal-santri` agar tata letak data dan script deployment Docker yang sudah digunakan dapat dipertahankan. `current` menunjuk rilis aktif; `shared/.env`, `shared/storage`, dan `shared/postgres` bertahan antar-rilis. APP_KEY dan hash password pengguna dipertahankan dari Instabox. Pengguna perlu masuk kembali pada domain baru.

Runtime berada di `/data/home/jurnal-santri/runtime/`: `compose.yaml`, `Dockerfile`, `nginx.conf`, dan `Caddyfile`. PHP 8.5, PostgreSQL 17, Nginx, scheduler, serta Caddy berjalan dalam container. Caddy membuka port 80/443, mengalihkan HTTP ke HTTPS, dan mengelola pembaruan sertifikat. Nginx hanya dipublikasikan ke `127.0.0.1:8080`; PostgreSQL tidak dipublikasikan. Sertifikat disimpan pada volume `jurnal-santri_caddy_data` dan konfigurasi Caddy pada `jurnal-santri_caddy_config`.

Runtime Sumopod merupakan adaptasi runtime Instabox. **Jangan menimpa konfigurasi runtime Sumopod dengan `tools/instabox/`**: domain, publikasi port, dan gateway HTTPS berbeda. Deployment aplikasi melalui pipeline tidak menimpa direktori runtime.

```sh
ssh monitoring-santri-sumopod
cd /data/home/jurnal-santri/runtime
docker compose --env-file ../shared/.env ps
docker compose --env-file ../shared/.env logs --tail 50 app web scheduler gateway
docker compose --env-file ../shared/.env exec -T -w /data/home/jurnal-santri/current app php artisan schedule:list
curl --fail https://jurnalmbsks.web.id/up
```

Jangan menampilkan `docker compose config` karena bisa memuat password; gunakan `config --quiet`. Jangan menjalankan `down --volumes` saat memperbarui aplikasi. Scheduler Sumopod aktif untuk persiapan jurnal pukul 00.01 dan retensi pukul 01.00 WIB.

Environment GitHub `production` kini memakai `VPS_AUTH_MODE=key`, `DEPLOY_RUNTIME=docker`, `DEPLOY_PATH=/data/home/jurnal-santri`, dan `HEALTHCHECK_URL=https://jurnalmbsks.web.id/up`. Secrets SSH sudah diarahkan ke Sumopod dengan key deployment tersendiri. Repository variable `DEPLOY_ENABLED=true` mengaktifkan deployment dari `main` setelah pemeriksaan lolos.

Pemindahan dilakukan dengan menghentikan pengisian dan scheduler Instabox sebelum backup akhir, lalu memulihkan aplikasi, PostgreSQL, storage, dan konfigurasi. Pemeriksaan membandingkan hash isi 14 tabel, ketiga file foto/logo, serta APP_KEY sebelum Sumopod dibuka untuk pengisian. HTTPS, aset frontend, login wali, dashboard, jurnal, laporan, foto privat, penolakan akses foto tanpa login, dan unduhan PDF diperiksa di server baru.

Backup akhir di Instabox: `/data/home/jurnal-santri/backups/sumopod-final-20261218/`. Hak akses filesystem membatasi salinan lokal pada pengguna komputer dan SYSTEM: `C:\Users\rizal\.ssh\monitoring-santri-migration\sumopod-final-20261218.tar`. Salinan pemulihan di Sumopod: `/home/ubuntu/jurnal-migration/final/`. Semua berisi data dan konfigurasi sensitif dan harus tetap privat. Backup ini dibuat saat migrasi; backup otomatis berkala belum dipasang.

VPS Instabox `monitoring-santri` dimatikan atas permintaan administrator pada 18 Desember 2026 setelah migrasi dan pemasangan panel selesai. Seluruh container lama dihentikan dengan tertib, data ditulis ke disk, kemudian mesin dimatikan; dashboard provider mengonfirmasi status **Stopped**. File dan database lama tetap disimpan, tetapi pengalihan HTTP 307 dari alamat Instabox lama sudah tidak tersedia selama mesin mati. Produksi dan panel berjalan di Sumopod. Setelah ada data baru di Sumopod, jangan membuka kembali database lama untuk penulisan atau sekadar mengembalikan DNS: pemulihan harus memakai data terbaru dari Sumopod agar tidak kehilangan perubahan.

Rujukan runtime: [Docker Engine pada Ubuntu](https://docs.docker.com/engine/install/ubuntu/), [Caddy dengan Docker Compose](https://caddyserver.com/docs/running#docker-compose), dan [HTTPS otomatis Caddy](https://caddyserver.com/docs/automatic-https).

## Panel pengelolaan container

Portainer Community Edition 2.45.6 tersedia di **https://panel.jurnalmbsks.web.id**. Akun panel terpisah dari akun Jurnal Santri. Username administrator adalah `admin`; kredensial disimpan privat di komputer administrator pada `D:\monitoring santri\artifacts\akses-panel-sumopod.txt` dan tidak masuk Git.

Sesudah login, pilih environment **Sumopod - MBSServe**, lalu **Containers** untuk melihat status, log, penggunaan resource, serta menjalankan, menghentikan, atau me-restart container. Container Jurnal Santri berada pada project `jurnal-santri`. Pembaruan kode aplikasi tetap melalui GitHub Actions; stack yang dibuat melalui Compose di luar Portainer dapat ditandai sebagai external dengan kontrol stack terbatas, sedangkan pengelolaan container tetap tersedia.

Portainer berjalan sebagai project Compose terpisah di `/data/home/container-panel/`, memakai image resmi yang dipasang dengan digest tetap dan volume persisten `portainer_data`. Batas memory 512 MB dan CPU 0,5 core. Akses langsung port 9000 hanya mendengarkan `127.0.0.1`; akses publik melalui Caddy dan HTTPS. Port agent 8000 dan HTTPS internal 9443 tidak dipublikasikan. Panel menggunakan socket Docker lokal untuk mengelola host, sehingga akun admin panel memiliki kendali penuh atas container dan volume.

```sh
ssh monitoring-santri-sumopod
cd /data/home/container-panel
docker compose config --quiet
docker compose ps
docker compose logs --tail 50 portainer
```

Konfigurasi awal panel dan konfigurasi gateway sebelum panel ditambahkan berada di `/data/home/container-panel/backups/`. Direktori ini memuat konfigurasi privat; data akun dan pengaturan aktif berada pada volume `portainer_data`. Saat mengganti versi Portainer, cadangkan volume tersebut terlebih dahulu dan pertahankan volumenya saat mengganti container.

Pemasangan memverifikasi penolakan API tanpa autentikasi, login admin, visibilitas kelima container aplikasi, log, metrik resource, serta pembuatan/start/stop/penghapusan container percobaan tanpa menyentuh container aplikasi. Rujukan: [instalasi resmi Portainer CE](https://docs.portainer.io/start/install-ce/server/docker/linux).

Untuk pembaruan aplikasi otomatis, ikuti **CI/CD GitHub Actions** di bawah. Bagian instalasi manual berikut adalah alternatif, dengan tata letak direktori berbeda.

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
    fastcgi_pass unix:/run/php/php8.5-fpm.sock;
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

## CI/CD GitHub Actions

Workflow ada di `.github/workflows/deploy.yml` (aplikasi berada di root repository). Pull request menjalankan validasi Composer, Pint, TypeScript/build, PHPUnit dengan PostgreSQL 17, dan audit dependensi. Push ke **main** menjalankan pemeriksaan yang sama, lalu otomatis deploy jika semuanya lolos dan repository variable `DEPLOY_ENABLED=true`. Biarkan `false` selama menyiapkan server. Commit lokal perlu di-**push** ke GitHub terlebih dahulu. Branch fitur tidak mengubah VPS. Untuk mengulang deployment, buka Actions > CI and deploy VPS > Run workflow, pilih `main`.

Build dikerjakan di runner GitHub. Hanya source yang tercatat dalam commit, `vendor` tanpa dependensi pengembangan, dan `public/build` yang dikirim. VPS tidak membutuhkan Node.js atau akses GitHub untuk mengambil source. `.env`, kunci, dan data produksi tidak ikut dalam arsip.

### 1. Persiapan VPS sekali saja

Pasang PHP CLI/FPM 8.5 dengan ekstensi di atas, Composer 2, Nginx, PostgreSQL, `curl`, `tar`, dan `flock` (paket `util-linux`). Buat database dan kredensial produksi. Contoh berikut dijalankan administrator VPS; sesuaikan user dan grup PHP-FPM jika bukan `www-data`:

```sh
sudo adduser deploy
sudo usermod -aG www-data deploy
sudo install -d -o deploy -g www-data -m 2750 /var/www/jurnal-santri
sudo install -d -o deploy -g www-data -m 2750 /var/www/jurnal-santri/releases /var/www/jurnal-santri/shared
sudo install -d -o deploy -g www-data -m 2770 \
  /var/www/jurnal-santri/shared/storage/app/private \
  /var/www/jurnal-santri/shared/storage/app/public \
  /var/www/jurnal-santri/shared/storage/framework/cache/data \
  /var/www/jurnal-santri/shared/storage/framework/cache/locks \
  /var/www/jurnal-santri/shared/storage/framework/sessions \
  /var/www/jurnal-santri/shared/storage/framework/views \
  /var/www/jurnal-santri/shared/storage/logs
```

Login SSH baru setelah perubahan grup. Buat `/var/www/jurnal-santri/shared/.env` dari `.env.example`, isi konfigurasi produksi di bagian atas termasuk `APP_ENV=production`, `APP_DEBUG=false`, `DB_PORT=5432`, dan `CACHE_STORE=database`. Buat APP_KEY **sekali** dengan `php -r 'echo "base64:".base64_encode(random_bytes(32)).PHP_EOL;'` dan simpan hasilnya sebagai `APP_KEY`. Pertahankan key ini pada setiap rilis. Atur file dimiliki `deploy:www-data`, mode `640`.

Jangan mengganti `.env` atau storage produksi dengan file lokal. Jika sudah ada pemasangan manual, salin `.env` serta seluruh isi `storage/` ke `shared/` dalam jendela pemeliharaan sebelum beralih; simpan instalasi lama untuk pemulihan. Rilis tidak membuat symlink publik untuk foto privat.

Atur Nginx menggunakan contoh sebelumnya dengan **root `/var/www/jurnal-santri/current/public`**. Tetap gunakan `$realpath_root` pada `SCRIPT_FILENAME`; ini membuat PHP-FPM mengikuti direktori rilis yang aktif. Pastikan user FPM bisa membaca source dan `.env`, serta menulis `shared/storage` dan `bootstrap/cache` tiap rilis. Aktifkan HTTPS dan uji konfigurasi dengan `sudo nginx -t` lalu reload Nginx. Sebelum deployment pertama, `current` memang belum ada.

### 2. Kunci SSH khusus deployment

Buat key di komputer administrator (bukan di repository):

```sh
ssh-keygen -t ed25519 -f jurnal-deploy -C github-actions-jurnal
```

Gunakan key khusus tanpa passphrase untuk runner. Tambahkan isi `jurnal-deploy.pub` ke `~deploy/.ssh/authorized_keys` di VPS, awali baris dengan `restrict ` untuk mematikan forwarding dan PTY. Direktori `.ssh` harus mode `700`, `authorized_keys` mode `600`, milik `deploy`. User ini tidak memerlukan sudo. Simpan private key hanya di GitHub Secrets dan tempat aman administrator.

Ambil host key VPS dari koneksi tepercaya:

```sh
ssh-keyscan -p 22 -H IP-ATAU-HOST-VPS > known_hosts
ssh-keygen -lf known_hosts
```

**Cocokkan fingerprint** dengan host key melalui console VPS/provider, misalnya `ssh-keygen -lf /etc/ssh/ssh_host_ed25519_key.pub`. `ssh-keyscan` sendiri tidak memverifikasi identitas server. Jika port SSH bukan 22, sesuaikan perintahnya. Pipeline mewajibkan host key cocok dan tidak menonaktifkan pemeriksaan SSH.

### 3. Pengaturan GitHub

Buat repository GitHub dengan root proyek ini, lalu gunakan branch produksi `main`. Di Settings > Environments, buat environment **production**. Batasi deployment environment ke `main`. Jangan aktifkan required reviewers jika menginginkan deploy otomatis tanpa persetujuan manual.

Isi environment secrets berikut:

| Secret | Isi |
| --- | --- |
| `VPS_HOST` | IP IPv4 atau hostname VPS, tanpa `https://` |
| `VPS_USER` | `deploy` |
| `VPS_PORT` | Port SSH, misalnya `22` (default jika kosong) |
| `VPS_SSH_KEY` | Seluruh isi private key `jurnal-deploy`, termasuk baris BEGIN/END |
| `VPS_KNOWN_HOSTS` | Seluruh isi file `known_hosts` yang sudah diverifikasi |

Isi environment variables berikut (bukan secrets):

| Variable | Contoh |
| --- | --- |
| `DEPLOY_PATH` | `/var/www/jurnal-santri` (path absolut tanpa spasi) |
| `HEALTHCHECK_URL` | `https://jurnal.sekolah.sch.id/up` |

Jangan menyimpan `.env` produksi di GitHub. Password database CI hanya digunakan oleh PostgreSQL sementara pada runner, terpisah dari VPS. Batasi akses perubahan workflow dan lindungi `main` dengan pull request serta pemeriksaan wajib sesuai kebutuhan tim.

### 4. Deployment pertama dan scheduler

Push commit ke `main`, lalu pantau kedua job `verify` dan `deploy` pada tab Actions. Script mengambil lock agar deployment tidak bertabrakan, memasang `.env`/storage bersama, memeriksa konfigurasi dan kebutuhan PHP, menjalankan migration tanpa seeder, membuat cache Laravel, mengganti symlink `current` secara atomik, dan memeriksa `/up` lewat HTTPS. Environment production hanya dibuka oleh job deploy setelah CI lolos.

Setelah deployment pertama sukses, jalankan sebagai user `deploy`:

```sh
cd /var/www/jurnal-santri/current
php artisan jurnal:admin admin-sekolah --name="Admin Sekolah"
php artisan schedule:list
```

Tambahkan cron pada user `deploy` (menggantikan path cron instalasi manual):

```cron
* * * * * cd /var/www/jurnal-santri/current && php artisan schedule:run >> /dev/null 2>&1
```

Pipeline mengirim sinyal `queue:restart` jika worker queue digunakan. Kelola worker dengan Supervisor/systemd dan arahkan working directory ke `current`. Jika worker belum digunakan, tidak perlu menyalakannya untuk scheduler ini.

### Kegagalan dan pemulihan

- CI gagal: deployment tidak dijalankan. Baca log langkah yang gagal dan perbaiki penyebabnya.
- Migration/optimasi gagal sebelum aktivasi: symlink tetap menunjuk rilis lama. Periksa log dan database sebelum mencoba lagi.
- Pemeriksaan HTTPS gagal setelah aktivasi: script mengembalikan symlink ke rilis sebelumnya dan job tetap berstatus gagal. Pada deployment pertama belum ada rilis cadangan.
- Rollback kode **tidak mengembalikan database**. Gunakan migration yang kompatibel dengan rilis sebelumnya; backup PostgreSQL sebelum perubahan skema dan uji pemulihannya. Hindari menghapus/rename kolom yang masih dibutuhkan rilis lama.
- Rilis lama dipertahankan untuk pemulihan. Pantau kapasitas disk dan bersihkan hanya rilis yang sudah tidak dibutuhkan, setelah memastikan direktori tersebut bukan target `current` dan bukan `shared`. File sementara biasanya dihapus otomatis; koneksi yang terputus keras bisa meninggalkan arsip di `/tmp`.

Untuk rollback manual, pilih ID folder rilis yang sudah diketahui baik. Sebagai `deploy`, ambil lock yang sama agar tidak bertabrakan dengan pipeline:

```sh
(
  flock -w 300 9 || exit 1
  cd /var/www/jurnal-santri || exit 1
  target="/var/www/jurnal-santri/releases/ID-RILIS-SEBELUMNYA"
  test -f "$target/artisan" || exit 1
  ln -s "$target" rollback-next && mv -Tf rollback-next current || exit 1
  cd current || exit 1
  php artisan queue:restart
  curl --fail https://DOMAIN-SEKOLAH/up
) 9>/var/www/jurnal-santri/.deploy.lock
```

Endpoint `/up` memeriksa boot Laravel; ini bukan pemeriksaan lengkap login, query database, unggahan atau scheduler. Lakukan uji fungsi pada deployment pertama. Menyimpan foto di `shared` menjaga foto antar-rilis, tetapi bukan backup; aturan retensi aplikasi tetap berlaku.

Rujukan: [GitHub Actions deployments](https://docs.github.com/en/actions/how-tos/deploy/configure-and-manage-deployments/control-deployments), [Laravel deployment](https://laravel.com/php/docs/13.x/deployment).

## Riwayat deployment Instabox

Bagian ini mencatat konfigurasi sebelum migrasi. Produksi saat ini berada di Sumopod; konfigurasi GitHub dan layanan lama sudah berubah sesuai bagian Produksi Sumopod di atas.

Repository `Rizalibrah08/jurnal-siswa` memakai root aplikasi langsung. Mesin Instabox bernama `monitoring-santri`, dengan deployment root `/data/home/jurnal-santri`. Aplikasi tersedia di `https://8080-agriiqof4ymytruaq7hroydd5i.instabox.tech`. SSH menuju gateway `ssh.instabox.sh:2222`, menggunakan token sebagai username. Token disimpan sebagai secret `VPS_USER`; tidak ada private key atau password yang dibutuhkan gateway ini. Key SSH biasa yang dibuat lokal tidak digunakan untuk mode ini.

Environment GitHub `production` dibatasi ke branch `main`, dengan variables `VPS_AUTH_MODE=instabox-token`, `DEPLOY_RUNTIME=docker`, `DEPLOY_PATH=/data/home/jurnal-santri`, dan `HEALTHCHECK_URL` menunjuk `/up` pada URL tersebut. Secrets lainnya adalah `VPS_HOST`, `VPS_PORT`, dan `VPS_KNOWN_HOSTS`. Untuk VPS biasa, gunakan `VPS_AUTH_MODE=key`, `DEPLOY_RUNTIME=native`, dan lengkapi `VPS_SSH_KEY` sesuai panduan sebelumnya.

PHP 8.5, Nginx, PostgreSQL 17, dan scheduler berjalan dalam container. Konfigurasi runtime berada di `tools/instabox/` dan dipasang di `/data/home/jurnal-santri/runtime/`. Rilis, `.env`, foto, dan data PostgreSQL berada di `/data`; file produksi tidak disimpan di GitHub.

Perintah operasional dari SSH (jangan tampilkan hasil `docker compose config` karena dapat memuat password; gunakan `config --quiet`):

```sh
cd /data/home/jurnal-santri/runtime
docker compose --env-file ../shared/.env ps
docker compose --env-file ../shared/.env logs --tail 50 app web scheduler
docker compose --env-file ../shared/.env exec -T -w /data/home/jurnal-santri/current app php artisan schedule:list
```

Untuk membangun kembali runtime setelah perubahan `tools/instabox/` atau setelah mesin di-stop: salin ketiga file runtime ke direktori runtime di atas, lalu jalankan `docker compose --env-file ../shared/.env build app` dan `docker compose --env-file ../shared/.env --profile scheduler up -d`. Docker daemon dan image berada di luar `/data`; `/data` menyimpan source dan database agar dapat dipasang kembali. Jangan menjalankan `down --volumes` atau mengosongkan `shared` untuk memperbarui aplikasi.

Mesin ini menerapkan auto-pause 30 menit dan maksimum runtime 2 jam per sesi pada saat pemasangan. Akses URL bisa membangunkan mesin yang auto-pause, tetapi batas runtime dan penghentian manual tetap mengikuti kebijakan Instabox. Scheduler tidak berjalan ketika mesin berhenti/terjeda. Hosting produksi yang harus terus aktif perlu kapasitas dan paket yang sesuai; konfigurasi ini tidak menambahkan ping atau aktivitas buatan untuk melewati batas layanan.

Rujukan: [Instabox SSH](https://instabox.sh/docs/access/ssh), [port HTTPS](https://instabox.sh/docs/access/ports), dan [auto-pause/max-run](https://instabox.sh/docs/configuration/auto-pause).
