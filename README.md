# Bulking Tracker — Paket Siap Hosting (GitHub Pages + Supabase)

Web bulking berbahasa Indonesia: daftar/masuk cukup **username + kata sandi** (tanpa alamat email di UI mana pun), lalu tiap akun punya data sendiri — target kalori & protein, log makan, berat badan, latihan, dan download Excel.

> **Deskripsi utama aplikasi:** “Naikin berat badan dengan terukur — hitung kalori, atur protein, dan pantau progresmu tiap hari.”

## Tampilan (disamakan dengan versi Muse)

Tampilan paket ini disamakan dengan versi Muse: palet sage/lime (`#eef0e6` / `#5c8a00` / `#86c400` terang, `#121417` / `#c6f24e` gelap mengikuti `prefers-color-scheme`, toggle bulan manual memakai token yang sama), font condensed uppercase untuk semua judul dan angka besar, latar solid tanpa gradien/shadow (flat), kartu `rounded-3xl` (24px), halaman login terpusat 448px dengan judul tiga baris “MAKAN. / SURPLUS. / NAIK MASSA.” dan tab Masuk/Daftar, dashboard kolom tunggal 768px dengan cincin progres kalori 196px, gauge BMI 4 segmen, batang 7 hari, dan bottom nav tetap berisi Hari Ini / Makanan / Berat / Profil (log Latihan tetap ada, dibuka lewat kartu “Latihan” di dashboard). Styling file Excel tidak berubah (tetap header oranye ber-styling seperti sebelumnya).

## UI tahan gagal CDN + pesan error merah (perbaikan 9 Des 2026)

`app.js` sengaja **bukan** `type="module"` dan tidak memakai static import Supabase dari CDN: static import yang gagal/diblokir mematikan seluruh modul sebelum listener UI terpasang, sehingga tombol tema dan tab Masuk/Daftar tidak bereaksi sama sekali (bug yang terjadi 9 Des 2026, padahal CSS sudah live). Supabase kini dimuat non-blokir lewat script UMD di `index.html` (`window.supabase`) dengan fallback dynamic `import()` ber-`try/catch`; variabel client internal bernama `supabaseClient` (bukan `supabase`, karena bundle UMD mendeklarasikan `var supabase` di top-level dan `let supabase` akan bentrok). Listener tema, tab Masuk/Daftar, dan submit auth dipasang **paling awal** di `init()`, tiap tahap dibungkus `try/catch`, dan sesi Supabase baru diperiksa setelahnya secara async.

Kalau gagal, ada keterangan **merah yang jelas dan menetap** (bukan toast yang hilang): saat Supabase gagal dimuat, muncul banner merah + teks merah di bawah form login (`#authError`, warna `var(--danger)`): “Supabase gagal dimuat, periksa koneksi internet lalu muat ulang halaman.” Submit masuk/daftar saat Supabase belum tersedia juga menampilkan pesan merah yang sama, dan login/daftar yang gagal (mis. “Username atau kata sandi salah.”) tampil merah di bawah form lewat `showError`. Semua ini sudah diuji di Chromium headless: dengan CDN diblokir total (UI tetap hidup, pesan merah tampil) dan dengan CDN aktif (client terbentuk, login gagal menampilkan pesan merah).

## Fitur

- **Auth username + kata sandi saja.** Username unik (3–20 karakter, huruf/angka/underscore, disimpan lowercase). Data tiap akun terpisah.
- **Onboarding profil:** nama tampilan, umur, jenis kelamin, tinggi, berat awal, berat target, tingkat aktivitas. Dihitung otomatis: BMR (Mifflin-St Jeor), TDEE, target bulking = TDEE + 300 kkal, protein 1,8 g/kg, lemak 25% kalori, sisanya karbo.
- **Dashboard:** sisa kalori/protein/karbo/lemak hari ini, progres 7 hari, indikator **BMI gauge 4 warna** (Kurus < 18,5 · Ideal 18,5–24,9 · Gemuk 25–29,9 · Obesitas ≥ 30) + angka BMI + rentang berat ideal.
- **Log makan harian:** tambah manual (nama, kalori, protein, karbo, lemak, jenis makan: sarapan/makan siang/makan malam/camilan) + preset makanan Indonesia: nasi putih 100 g, ayam dada 100 g, telur 1 butir, tempe 100 g, tahu 100 g, susu full cream 250 ml, pisang, oatmeal 50 g, daging sapi 100 g, whey 1 scoop. Bisa hapus entri.
- **Tracking berat:** tambah berat + tanggal, grafik garis (canvas, tanpa library berat), riwayat + perubahan dari catatan sebelumnya.
- **Log latihan:** tanggal, latihan, set × repetisi × beban.
- **Download Excel (.xlsx) per akun, ber-styling rapi** — 4 sheet: Ringkasan, Log Makanan, Ringkasan Harian, Berat Badan. Header berwarna oranye dengan teks putih tebal, baris selang-seling (zebra), baris total tebal dengan garis atas, format angka rapi (kalori tanpa desimal; protein/karbo/lemak & berat 1 desimal), lebar kolom otomatis mengikuti isi, freeze pane di bawah header, autofilter, judul sheet + tanggal export di baris atas, dan warna kategori BMI di sheet Ringkasan. Dibuat dengan **ExcelJS** (bukan SheetJS — versi gratis SheetJS tidak menyimpan warna/border sel). Terbuka normal di Excel dan LibreOffice.
- **Laporan Bulanan (.xlsx)** — di tab Profil, pilih bulan (misalnya Desember 2026) lalu klik **Download Laporan Bulanan (.xlsx)**. File `bulking-laporan-bulanan-YYYY-MM.xlsx` berisi 4 sheet khusus bulan itu:
  1. **Ringkasan Bulan** — nama user, bulan, berat awal & akhir bulan, perubahan berat, rata-rata kalori/protein/karbo/lemak per hari (dihitung dari hari yang tercatat), total hari tercatat, hari yang mencapai target kalori, BMI awal vs akhir bulan + kategori.
  2. **Ringkasan Harian** — satu baris per tanggal dalam bulan itu (1–31, lengkap termasuk hari tanpa data yang tampil 0/kosong), dengan total kalori, protein, karbo, lemak, % terhadap target, berat hari itu, dan status Tercapai/Belum tercapai, plus baris TOTAL dan RATA-RATA / HARI TERCATAT.
  3. **Log Makanan** — semua log makan di bulan yang dipilih + baris TOTAL.
  4. **Berat Badan** — tanggal + berat + BMI + kategori + perubahan dari catatan sebelumnya + baris TOTAL PERUBAHAN.
  Styling sama dengan export lengkap (header oranye teks putih tebal, zebra, freeze pane, autofilter, format tanggal `09-Dec-2026`, warna kategori BMI, dan warna % target: hijau ≥ 100%, kuning 80–99%, merah < 80%).
- **Teknologi:** frontend statis tanpa build step (`index.html` + `styles.css` + `app.js`), Supabase JS v2 via CDN, ExcelJS via CDN. Semua path aset relatif (`./styles.css`, `./app.js`) supaya jalan di subpath GitHub Pages `https://<username>.github.io/<repo>/`.

## Struktur file

```
bulking-tracker-hosting/
├── index.html                  # Aplikasi (semua halaman: auth, onboarding, dashboard, makan, berat, latihan, profil)
├── styles.css                  # Tema sage/lime ala versi Muse (terang + gelap), font condensed, kartu rounded-3xl, bottom nav
├── app.js                      # Semua logika: auth, kalkulator, log, grafik, export Excel
├── config.js.example           # Contoh config Supabase → salin jadi config.js (lihat langkah 4)
├── .env.example                # Referensi variabel (untuk Vercel / lokal, bukan dibaca Pages)
├── vercel.json                 # Alternatif deploy Vercel (bukan jalur utama)
├── .github/workflows/deploy-pages.yml   # Deploy otomatis ke GitHub Pages tiap push ke main
├── supabase/schema.sql         # Tabel + RLS (jalankan sekali di SQL Editor Supabase)
└── README.md                   # File ini
```

---

## Langkah 1 — Buat repo GitHub baru & push semua file ini

1. Di GitHub, buat repository baru (misalnya `bulking-tracker`). Boleh publik atau privat — Pages gratis untuk keduanya (repo publik paling mudah).
2. Di komputermu, masuk ke folder paket ini lalu:
   ```bash
   git init
   git add .
   git commit -m "Bulking Tracker: GitHub Pages + Supabase"
   git branch -M main
   git remote add origin https://github.com/<username>/bulking-tracker.git
   git push -u origin main
   ```
   Ganti `<username>` dengan username GitHub-mu dan `bulking-tracker` dengan nama repomu.
3. **PENTING — isi `config.js` dulu sebelum push** (lihat Langkah 4). Kalau kamu push dulu tanpa `config.js`, situs tetap ter-deploy tapi menampilkan banner “Supabase belum diatur” sampai `config.js` ditambahkan.

## Langkah 2 — Aktifkan GitHub Pages

1. Buka repo di GitHub → **Settings → Pages**.
2. Di **Build and deployment → Source**, pilih **GitHub Actions** (bukan “Deploy from a branch”).
3. Push apa pun ke branch `main` (atau jalankan workflow manual di tab **Actions**) — workflow `.github/workflows/deploy-pages.yml` akan men-deploy otomatis.
4. Tunggu sampai workflow hijau, lalu buka URL-mu:
   `https://<username>.github.io/<repo>/`
   Perhatikan ada `/<repo>/` di belakangnya — semua path aset di paket ini sudah relatif, jadi situs jalan di subpath ini, bukan hanya di root domain.

## Langkah 3 — Buat project Supabase + jalankan schema.sql

1. Buka [supabase.com](https://supabase.com) → buat akun/project gratis (Free tier cukup).
2. Di dashboard project, buka **SQL Editor → New query**.
3. Buka file `supabase/schema.sql` dari paket ini, salin **seluruh isinya**, tempel ke SQL Editor, klik **Run**.
4. Pastikan tabel terbentuk: **Table Editor** harus menampilkan `profiles`, `food_logs`, `weight_logs`, `workouts`.
5. **WAJIB — matikan konfirmasi pendaftaran:** Supabase Dashboard → **Authentication → Providers → Email** (atau **Authentication → Settings**) → matikan **Confirm email** / **Enable email confirmations**. Kalau ini menyala, akun baru tidak bisa langsung masuk karena alamat internalnya bukan alamat sungguhan (lihat “Trik username” di bawah).
6. **RLS wajib aktif** — `schema.sql` sudah mengaktifkan Row Level Security di semua tabel + policy `auth.uid() = user_id` / `= id`. Jangan menonaktifkan RLS. Tanpa RLS, anon key yang terlihat publik bisa dipakai siapa pun untuk membaca data orang lain.

## Langkah 4 — Cara isi config Supabase untuk GitHub Pages

GitHub Pages itu **static hosting tanpa build step**: file `.env` dan environment variables **tidak dibaca otomatis** saat runtime. Jadi config dibaca dari file `config.js` yang di-load `index.html`.

1. Salin contohnya:
   ```bash
   cp config.js.example config.js
   ```
2. Buka `config.js`, isi 2 nilai dari Supabase Dashboard → **Settings → API**:
   - `SUPABASE_URL` — Project URL, contoh `https://abcd1234.supabase.co`
   - `SUPABASE_ANON_KEY` — anon / publishable key (bukan `service_role`!)
3. Simpan, lalu `git add config.js && git commit -m "Isi config Supabase" && git push` — workflow akan deploy ulang otomatis.

### ⚠️ Keamanan anon key — baca sebelum push ke repo publik

- **Anon key BOLEH terlihat publik** — anon key memang dirancang untuk dipakai di frontend. Yang melindungimu adalah **RLS** (sudah aktif via `schema.sql`): user hanya bisa baca/tulis datanya sendiri.
- **JANGAN PERNAH** memasukkan **`service_role` key** ke `config.js`, `.env`, atau repo. Key itu melewati RLS dan bisa membaca/menghapus semua data.
- Kalau repomu publik dan kamu tetap tidak nyaman ada key di repo, alternatifnya: buat repo **privat** (Pages tetap bisa jalan), atau pindah ke Vercel (lihat bagian alternatif di bawah) dan isi key lewat environment variables di dashboard Vercel, bukan di file.

## Langkah 5 — Cara test register akun pertama

1. Buka URL GitHub Pages-mu.
2. Di halaman Masuk/Daftar, isi **Username** (misalnya `pochiie`), **Nama tampilan**, **Kata sandi** (minimal 6 karakter), klik **Daftar akun baru**.
3. Lengkapi profil: umur, jenis kelamin, tinggi, berat awal, berat target, aktivitas → **Simpan & hitung targetku**.
4. Cek dashboard: target kalori tampil (misalnya 55 kg / 170 cm / 22 th, aktivitas sedang → ±2.637 kkal), BMI tampil dengan gauge berwarna.
5. Tambah makanan dari preset (misalnya “Ayam dada 100g”), catat berat, lalu di tab **Profil** klik **Download Excel (.xlsx)** — file harus berisi 4 sheet ber-styling rapi.
6. Uji laporan bulanan: di tab **Profil**, pastikan pemilih bulan terisi bulan berjalan, klik **Download Laporan Bulanan (.xlsx)** — file `bulking-laporan-bulanan-YYYY-MM.xlsx` harus berisi 4 sheet (Ringkasan Bulan, Ringkasan Harian, Log Makanan, Berat Badan); sheet Ringkasan Harian harus punya satu baris untuk setiap tanggal dalam bulan itu, termasuk hari tanpa data (0 kkal). Coba juga pilih bulan lain yang belum ada datanya — laporannya tetap terbentuk dengan semua tanggal bernilai 0.
6. Uji pemisahan akun: keluar, daftar akun kedua dengan username berbeda → dashboard dan log-nya harus kosong, tidak melihat data akun pertama.
7. Uji username duplikat: daftar lagi dengan username yang sama (beda huruf besar/kecil juga ditolak) → harus muncul pesan “Username sudah dipakai”.

## Troubleshooting umum

| Gejala | Penyebab & perbaikan |
|---|---|
| Banner “Supabase belum diatur” | `config.js` belum ada / masih berisi `PASTE-...`. Salin dari `config.js.example`, isi URL + anon key, push ulang. |
| Daftar berhasil tapi tidak bisa masuk | Konfirmasi pendaftaran masih menyala di Supabase. Matikan **Confirm email** (Langkah 3.5), lalu daftar akun baru. |
| “Username sudah dipakai” padahal baru | Username sudah ada di tabel `profiles` (cek Table Editor). Pakai username lain. |
| Data tidak tersimpan / error RLS | Pastikan `schema.sql` sudah di-Run sampai selesai dan RLS + policy ada (cek **Authentication → Policies**). |
| Halaman putih / 404 di Pages | Pastikan Source Pages = **GitHub Actions**, workflow di tab Actions hijau, dan URL memakai `/<repo>/` di belakangnya. |
| Excel tidak terunduh | Periksa koneksi (ExcelJS dimuat dari CDN jsDelivr). Coba muat ulang halaman. |
| Laporan bulanan semua 0 / kosong | Itu normal kalau bulan yang dipilih belum ada log makan/berat — sheet Ringkasan Harian tetap menampilkan semua tanggal dengan 0. Pilih bulan yang ada datanya, atau isi log dulu lalu unduh lagi. |
| Tampilan berantakan di HP | Pastikan membuka URL Pages (bukan membuka `index.html` langsung dari file explorer tanpa server). |

## Trik username (kenapa tidak butuh alamat email)

Supabase Auth secara internal tetap butuh alamat berbentuk akun, jadi aplikasi membuat akun internal tersembunyi dengan pola:

```
<username-lowercase>@bulking.app
```

Contoh: username `Pochiie` → akun internal `pochiie@bulking.app` + kata sandi yang dimasukkan user. Alamat internal ini **tidak pernah ditampilkan di UI mana pun** — user hanya melihat dan mengetik username + kata sandi. Username asli disimpan di kolom `profiles.username` (unik) dan dipakai untuk cek duplikat. Karena alamat internal bukan alamat sungguhan, **konfirmasi pendaftaran wajib dimatikan** (Langkah 3.5); kalau tidak, user baru tidak akan pernah menerima tautan konfirmasi dan tidak bisa masuk.

## Alternatif: Vercel (bukan jalur utama)

Kalau suatu saat mau pindah dari GitHub Pages ke Vercel:

1. Import repo yang sama di [vercel.com](https://vercel.com) → **Add New → Project → Import**.
2. Framework Preset: **Other** (static site, tanpa build). File `vercel.json` di paket ini sudah disiapkan.
3. Di **Settings → Environment Variables**, isi `SUPABASE_URL` dan `SUPABASE_ANON_KEY`.
4. Deploy. Catatan: karena paket ini static tanpa build step, variabel Vercel tidak otomatis masuk ke `config.js` — cara termudah di Vercel tetap memakai `config.js` yang sama seperti di GitHub Pages, atau tambahkan build step kecil yang menulis `config.js` dari env saat deploy.

## Yang belum bisa dites tanpa akun Supabase asli

- Login/register live, pemisahan data antar akun, dan export Excel dari data sungguhan — semua butuh Project URL + anon key Supabase yang valid dan `schema.sql` yang sudah dijalankan. Di lingkungan pengembangan paket ini, yang sudah terverifikasi: sintaks `app.js` (`node --check`), halaman tersaji via server lokal termasuk dari subpath, dan file Excel ber-styling yang dihasilkan logika export yang sama (dicek dengan `openpyxl`: header berwarna/teks putih tebal, zebra, total tebal, freeze pane, autofilter, format angka, warna kategori BMI).
