# Jurnal Santri — MBS Kampung Sawah

Web app Laravel 13 + Inertia.js 3 + React 19 + TypeScript + Tailwind CSS 4, dengan PostgreSQL. Tampilan memakai referensi di `../desain/`. Keputusan kebutuhan ada di `../docs/KEPUTUSAN.md` dan mengungguli draf PRD/SRS.

## Membuka aplikasi pada komputer ini

Alamat: **http://127.0.0.1:8000**. Folder aplikasi: `D:\monitoring santri\aplikasi`.

Jika server belum berjalan, buka PowerShell:

```powershell
cd 'D:\monitoring santri\aplikasi'
.\start.ps1
```

Docker Desktop harus aktif. `start.ps1` mengaktifkan konfigurasi GD lokal tanpa mengubah konfigurasi PHP sistem dan menjalankan PostgreSQL melalui Docker Compose. Server pengembangan hanya mendengarkan localhost.

Halaman `/masuk` khusus wali santri. Musyrif, guru/wali kelas, dan admin mengakses `/masuk/petugas` secara langsung; tautannya tidak ditampilkan pada halaman wali. Akses tersembunyi tersedia dengan menekan logo sekolah 5 kali berturut-turut (jeda antarklik maksimal 3 detik), pada desktop maupun HP.

### Akun contoh lokal

| Peran | Masuk |
| --- | --- |
| Wali | Kelas 8A → Ahmad Fauzan → `15032013` |
| Admin | halaman `/masuk/petugas` → `admin` / `AdminSantri!2026` |
| Musyrif dan wali kelas | halaman `/masuk/petugas` → `ridwan` / `PetugasSantri!2026` |
| Wali kelas | halaman `/masuk/petugas` → `nuraini` / `PetugasSantri!2026` |

Semua data contoh sintetis. Akun demo tidak boleh dipakai untuk produksi. Petugas yang dibuat melalui admin wajib mengganti password saat pertama masuk atau setelah reset. Seeder contoh hanya dapat dijalankan pada lingkungan local/testing.

## Alur yang tersedia

- Wali: login per anak, jurnal harian, jawaban otomatis tersimpan, testimoni/saran harian, satu foto murojaah wajib bila ada sesi terlaksana, kirim/kirim ulang, pemberitahuan koreksi dan unduh PDF.
- Musyrif: dashboard, seluruh laporan/foto halaqoh sesuai penugasan saat ini, tandai ditinjau atau minta koreksi, ekspor Excel/PDF.
- Wali kelas: baca dashboard, jurnal, foto dan seluruh laporan kelas sesuai penugasan saat ini, tandai ditinjau atau minta koreksi, ekspor Excel/PDF; tanpa hak mengubah isian wali atau membuka kembali jurnal.
- Admin: tinjau seluruh laporan atau minta koreksi, data santri, impor Excel, buat/reset petugas, penugasan kelas/halaqoh, periode/peserta, kegiatan sebelum periode dimulai, buka kembali jurnal dengan alasan dan tenggat, audit, Excel/PDF dan ZIP foto.
- Jurnal terkunci pada **23.59 WIB**. Dibuka kembali hanya oleh admin. Rekap PDF harian/periode tanpa foto/tanda tangan. Data draf tetap terlihat pada petugas.
- Kegiatan termasuk Minggu, jawaban hanya Terlaksana/Belum terlaksana. Tidak dijawab berarti Belum diisi. Periode tidak tumpang tindih. Peserta baru dihitung sejak bergabung, keluar dihitung sebelum tanggal keluar.
- Foto privat JPEG/PNG/WebP maksimal 5 MB. Isi gambar diverifikasi dan direkode menjadi JPEG untuk membuang EXIF/lokasi. Foto lama baru dilepas setelah penggantian berhasil.
- Retensi per periode, pemberitahuan admin H-7, penghapusan otomatis tanpa backup foto. Kelengkapan historis dan tinjauan tidak berubah setelah retensi.
- Penugasan petugas langsung berlaku untuk seluruh laporan kelas/halaqoh tersebut, termasuk laporan lama dan hari ini. Petugas sebelumnya kehilangan akses setelah diganti atau dilepas. Riwayat kelas/halaqoh pada jurnal tetap dipertahankan.

## Instalasi baru

Persyaratan: PHP 8.3+ dengan PDO PostgreSQL, GD, mbstring, fileinfo, zip, XML/DOM; Composer; Node.js 22+; PostgreSQL 17. Lingkungan ini teruji dengan PHP 8.5 dan Node 24.

1. Salin `.env.example` ke `.env`; isi `DB_PASSWORD` dengan password acak milik Anda. Jangan commit `.env`.
2. Jalankan `composer install` dan `npm ci` (di Windows aktifkan GD melalui `$env:PHP_INI_SCAN_DIR = "$PWD/tools/php-conf"`).
3. Jalankan `docker compose up -d db` untuk database lokal. Port lokal PostgreSQL **55432**; data persisten dalam volume Docker.
4. Jalankan `php artisan key:generate`, `php artisan migrate`, dan `npm run build`.
5. Untuk data demo lokal jalankan `php artisan db:seed`. Untuk data sekolah kosong, gunakan `php artisan jurnal:admin username-admin` dan isi password melalui prompt tersembunyi; jangan menjalankan seeder demo.
6. Jalankan `php artisan serve` atau `start.ps1`.

Pengembangan tampilan: `npm run dev` pada terminal terpisah. Jika Vite berhenti dan file `public/hot` tertinggal, hapus file tersebut agar Laravel kembali memakai hasil `npm run build`.

## Jurnal dan laporan

**Jurnal Harian** digunakan wali untuk memilih tanggal, mengisi kegiatan/foto/testimoni/saran, dan mengirim laporan. Tanggal terkunci mengarah ke hasil baca. **Laporan** menyediakan tab Hasil harian (rincian tanpa kolom edit, status dan PDF) serta Rekap periode (jumlah terlaksana, belum terlaksana, dan belum diisi untuk seluruh data sesuai filter). Admin, musyrif, dan wali kelas dapat meninjau laporan berstatus Menunggu tinjauan pada rincian laporan sesuai cakupan aksesnya. Pilih Sudah ditinjau atau Minta koreksi dengan catatan wajib. Satu keputusan berlaku untuk seluruh peninjau; versi laporan mencegah keputusan lama menimpa tinjauan terbaru. Admin juga dapat membuka kembali jurnal dari halaman yang sama. Untuk mengubah isian, wali menggunakan tombol Ubah melalui jurnal selama tenggat aktif.

Untuk **wali kelas**, Laporan Siswa menampilkan satu ringkasan per siswa: jumlah hari lengkap, laporan terkirim, dan kegiatan terlaksana. Gunakan pencarian nama/NIS atau saringan isian belum lengkap, lalu pilih Lihat rincian untuk membaca jurnal per tanggal. Rekap kegiatan kelas tersedia pada tab terpisah. Semua angka mengikuti periode/tanggal/status yang dipilih.

Tab **Perlu perhatian** menampilkan siswa dengan laporan hari sebelumnya yang belum dikirim atau masih perlu koreksi, beserta jumlah hari dan tautan ke laporan pertama yang perlu ditindaklanjuti. Isian hari ini tidak dihitung. Daftar mengikuti filter laporan. Wali kelas dapat meninjau laporan kelasnya yang menunggu tinjauan melalui rincian laporan; isian wali tetap hanya dapat diubah oleh wali santri.

Untuk **admin, musyrif, dan wali kelas**, tab **Perlu ditinjau** berisi laporan terkirim berstatus Menunggu tinjauan, diurutkan dari waktu pengiriman terlama. Admin melihat seluruh laporan sesuai filter, musyrif sesuai penugasan halaqoh, dan wali kelas sesuai penugasan kelas. Tombol Tinjau membuka rincian dan formulir tinjauan. Setelah ditinjau atau diminta koreksi, laporan tidak lagi berada dalam antrean. Filter kelompok/tanggal/periode/siswa dan halaman antrean tetap berlaku saat halaman dimuat ulang; wali kelas tetap dapat kembali ke tab Ringkasan per siswa, Perlu perhatian, dan Rekap kegiatan.

**Persetujuan otomatis** berlaku untuk jurnal bertanggal mulai `JURNAL_AUTO_REVIEW_FROM` (default versi ini `2026-12-19`, WIB). Jurnal sebelum tanggal tersebut tetap ditinjau petugas, termasuk jika dibuka kembali setelah pembaruan. Setiap menit, scheduler menjalankan `php artisan jurnal:setujui-otomatis`: hanya laporan lengkap, sudah dikirim, dan masih Menunggu tinjauan yang disetujui setelah tenggat pukul 23.59 WIB atau tenggat perpanjangan admin. Draf, isian belum lengkap, dan permintaan koreksi tidak ikut disetujui. Status ditandai Disetujui otomatis dengan waktu dan audit sistem; peninjau tidak diatasnamakan petugas. Perubahan isian/foto atau pengiriman ulang setelah pembukaan kembali membatalkan penanda otomatis. Perintah `php artisan jurnal:setujui-otomatis --dry-run` menghitung laporan yang memenuhi syarat tanpa mengubah data. Untuk server yang menjalankan pembaruan pada tanggal berbeda, tetapkan tanggal mulai pemberlakuan ini secara eksplisit sebelum mengaktifkan scheduler. Di lokal, `start.ps1` menjalankan scheduler selama server pengembangan aktif.

## Logo sekolah

Buka **Admin > Pengaturan sekolah**, pilih PNG/JPEG/WebP maksimal 2 MB, lalu tekan **Simpan logo**. Pratinjau tersedia sebelum menyimpan. Logo menggantikan tanda JS di login dan menu aplikasi. Akses 5 klik logo tetap berlaku. Tombol **Gunakan logo bawaan** mengembalikan tanda JS.

## Impor Excel

File `.xlsx` maksimal 5 MB/1.000 baris. Baris pertama harus berisi persis:

```text
nis | nama | tanggal_lahir | kelas | halaqoh
```

`tanggal_lahir` adalah **teks** `YYYY-MM-DD`, misalnya `2013-03-15`. Nama kelas/halaqoh harus sudah ada dan sama persis dengan data aplikasi. NIS yang sudah ada memperbarui data santri. Satu baris tidak valid membatalkan seluruh impor. Ekspor Excel menulis isian sebagai teks sehingga karakter awal formula tidak dijalankan sebagai formula.

## Pemeriksaan

Database pengujian terpisah dari data lokal:

```powershell
docker compose exec -T db psql -U jurnal -d jurnal_santri -c 'CREATE DATABASE jurnal_santri_test;'
.\test.ps1
npx playwright test
composer audit
npm audit
```

Perintah pembuatan database pengujian PHP cukup sekali. `npx playwright test` menyalakan server terpisah di `http://127.0.0.1:8001` dan membuat database `jurnal_santri_browser_test` otomatis. Database khusus browser ini dikosongkan dan diisi data sintetis setiap kali pengujian dimulai. Script memeriksa koneksi sebelum pengosongan agar hanya database pengujian lokal tersebut yang dapat digunakan. Untuk menjalankan PHP tanpa script PowerShell: `php -d extension=gd vendor/bin/phpunit` (bila GD sudah aktif, hilangkan `-d extension=gd`).

Pemeriksaan mencakup akses antar keluarga/kelas/halaqoh, versi tab lama, batas waktu, kelengkapan, foto privat/penggantian gagal, koreksi/kirim ulang, reset password, retensi dan ekspor. Screenshot dan PDF pemeriksaan berada di `../artifacts/` dan tidak masuk Git.

## Scheduler dan produksi

Produksi berjalan di VPS Sumopod `MBSServe`: **[Jurnal Santri](https://jurnalmbsks.web.id)**. Panduan dan operasi server ada di [DEPLOYMENT.md](DEPLOYMENT.md). Push ke `main` menjalankan pemeriksaan lalu deployment otomatis melalui GitHub Actions ke Sumopod. HTTPS dan scheduler sudah aktif. VPS Instabox lama sudah dimatikan (Stopped); gunakan domain Sumopod karena pengalihan alamat lama tidak lagi aktif. Akun, data, foto, serta APP_KEY dipertahankan; masuk kembali pada domain baru menggunakan akun yang sama. Penguncian jurnal diperiksa langsung pada server. Scheduler diperlukan untuk retensi foto dan persiapan jurnal terjadwal:

```sh
php artisan schedule:run
php artisan jurnal:retensi
php artisan jurnal:siapkan
```

Untuk lokal yang ingin menguji scheduler terus berjalan, gunakan `php artisan schedule:work` pada terminal terpisah.

## Rujukan implementasi

- [Laravel authentication](https://laravel.com/docs/13.x/authentication)
- [Laravel file storage](https://laravel.com/docs/13.x/filesystem)
- [Laravel scheduling](https://laravel.com/docs/13.x/scheduling)
- [Inertia](https://inertiajs.com/)

## Batas pemeriksaan saat ini

Pengujian otomatis berjalan pada data sintetis. Migrasi Sumopod pada 18 Desember 2026 memverifikasi pemulihan data/file dengan hash yang sama, HTTPS/domain, scheduler aktif, login wali, jurnal/laporan, foto privat, dan unduhan PDF. Uji beban untuk 100 pengguna serentak dan pemulihan seluruh VPS setelah kehilangan mesin belum dilakukan. ZIP/PDF dibuat sinkron; gunakan filter periode/kelas untuk arsip besar. Tidak ada integrasi WhatsApp/email dan tidak ada backup foto otomatis sebelum retensi.
