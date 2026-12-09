# Bulking Tracker — Paket Siap Hosting (GitHub Pages, TANPA LOGIN)

Web bulking berbahasa Indonesia, **tanpa login, tanpa akun, tanpa server**: buka web, buat profil dengan nama tampilan saja, dan datanya tersimpan di perangkat masing-masing — terpisah per profil.

> **Deskripsi utama aplikasi:** “Naikin berat badan dengan terukur — hitung kalori, atur protein, dan pantau progresmu tiap hari.”

## Kenapa tanpa login? (9 Des 2026)

Versi sebelumnya memakai Supabase (register/login username + kata sandi). Di jaringan Indonesia, host Supabase (`*.supabase.co`) **tidak resolve di DNS** — register selalu gagal dengan pesan merah “Failed to fetch”, di WiFi maupun data HP, padahal proyek Supabase-nya sendiri berstatus Healthy dan URL-nya benar. Karena backend server tidak bisa dijangkau, penyimpanan dipindah ke **localStorage di perangkat masing-masing**. Tidak ada lagi panggilan jaringan untuk data, jadi aplikasi jalan walau offline dan tidak kena blokir DNS.

**Konsekuensi yang harus dipahami:** data hanya ada di perangkat/browser tempat profil dibuat. Ganti HP, ganti browser, atau hapus cache → data hilang, kecuali sudah dicadangkan (lihat “Cadangan data” di bawah). Data tidak ikut ke perangkat lain karena tidak ada akun yang mengikatnya.

## Cara data tersimpan

- Semua profil + data disimpan di satu kunci localStorage: `bt-profiles-v1` (plus `bt-theme` untuk tema terang/gelap).
- Satu perangkat bisa punya **banyak profil** (mis. “Pochiie”, “Budi”). Tiap profil punya data sendiri yang **terpisah total**: profil/onboarding, target kalori & protein, log makanan, berat badan, dan latihan. Ganti profil → dashboard dan semua log langsung berubah ke data profil itu. Profil aktif terakhir diingat, jadi membuka web lagi langsung masuk ke profil itu.
- Buat profil cukup dengan **Nama tampilan** saja — tanpa username, tanpa kata sandi, tanpa email. Profil bisa diganti, ditambah, dan dihapus dari halaman awal atau dari tab **Profil**.

## Fitur

- **Profil tanpa login:** pilih/buat profil di halaman awal, onboarding per profil (nama tampilan, umur, jenis kelamin, tinggi, berat awal, berat target, tingkat aktivitas). Dihitung otomatis: BMR (Mifflin-St Jeor), TDEE, target bulking = TDEE + 300 kkal, protein 1,8 g/kg, lemak 25% kalori, sisanya karbo.
- **Dashboard:** sisa kalori/protein/karbo/lemak hari ini (cincin progres kalori 196px), progres 7 hari, indikator **BMI gauge 4 warna** (Kurus < 18,5 · Ideal 18,5–24,9 · Gemuk 25–29,9 · Obesitas ≥ 30) + angka BMI + rentang berat ideal.
- **Log makan harian:** tambah manual (nama, kalori, protein, karbo, lemak, jenis makan: sarapan/makan siang/makan malam/camilan) + preset makanan Indonesia: nasi putih 100 g, ayam dada 100 g, telur 1 butir, tempe 100 g, tahu 100 g, susu full cream 250 ml, pisang, oatmeal 50 g, daging sapi 100 g, whey 1 scoop. Bisa hapus entri.
- **Preset bisa diedit (9 Des 2026):** di kartu “Preset cepat”, isi form kecil (Nama preset, Kalori, Protein, Karbo, Lemak) lalu **+ Simpan preset** — chip baru langsung muncul dan bisa diketuk seperti preset bawaan. Ketuk **✕** di chip untuk menghapus preset (langsung terhapus + toast “Preset dihapus”). Tombol **Kembalikan preset bawaan** mengembalikan 10 preset awal. Preset tersimpan **per profil** di localStorage (profil lama otomatis mendapat 10 preset bawaan saat pertama dibuka) dan ikut tercakup di cadangan JSON, jadi tidak hilang saat pindah HP.
- **Tanggal realtime WIB, tanpa tanggal masa depan (9 Des 2026):** semua tanggal default memakai tanggal WIB (`Asia/Jakarta`, bukan UTC — jadi dini hari WIB tidak lagi salah hari). Input tanggal (makan, berat, latihan) punya batas `max` = hari ini dan pemilih bulan punya `max` = bulan berjalan; batas ini dipasang saat buka aplikasi, setiap pindah tab, dan dicek ulang tiap menit supaya ikut berubah bila aplikasi dibiarkan terbuka melewati tengah malam. Tanggal/bulan masa depan yang diketik manual ditolak dengan **pesan merah** (“Tanggal tidak boleh di masa depan — pilih hari ini atau sebelumnya.”) dan nilainya dikembalikan ke hari ini; data masa depan tidak pernah tersimpan.
- **Tracking berat:** tambah berat + tanggal, grafik garis (canvas, tanpa library berat), riwayat + perubahan dari catatan sebelumnya.
- **Log latihan:** tanggal, latihan, set × repetisi × beban.
- **Download Excel (.xlsx) per profil, ber-styling rapi** — 4 sheet: Ringkasan, Log Makanan, Ringkasan Harian, Berat Badan. Header berwarna oranye dengan teks putih tebal, baris selang-seling (zebra), baris total tebal dengan garis atas, format angka rapi, lebar kolom otomatis, freeze pane, autofilter, dan warna kategori BMI di sheet Ringkasan. Dibuat dengan **ExcelJS** via CDN jsDelivr (satu-satunya CDN yang dipakai; terbukti bisa dijangkau). Kalau CDN ExcelJS gagal dimuat, tombol Excel menampilkan **pesan merah yang jelas** (“Library Excel gagal dimuat — periksa koneksi internet lalu muat ulang halaman…”), bukan diam — aplikasi inti tetap jalan.
- **Laporan Bulanan (.xlsx)** — di tab Profil, pilih bulan lalu klik **Download Laporan Bulanan (.xlsx)**. File `bulking-laporan-bulanan-YYYY-MM.xlsx` berisi 4 sheet khusus bulan itu: Ringkasan Bulan, Ringkasan Harian (satu baris per tanggal 1–31, lengkap termasuk hari tanpa data yang tampil 0/kosong), Log Makanan, Berat Badan. Styling sama dengan export lengkap, plus warna % target (hijau ≥ 100%, kuning 80–99%, merah < 80%).
- **Cadangan data (.json) — penting, di tab Profil:** tombol **Cadangkan data (.json)** mengunduh SEMUA profil + data di perangkat ini dalam satu file. Tombol **Pulihkan cadangan (.json)** membaca file itu kembali (profil baru ditambah, profil dengan id sama diperbarui). **Pakai ini untuk pindah HP:** di HP lama, unduh cadangan → kirim file-nya ke HP baru → di HP baru, buka web lalu Pulihkan cadangan. Tanpa cadangan, data tidak bisa pindah HP.
- **Tampilan:** disamakan dengan versi Muse — palet sage/lime (`#eef0e6` / `#5c8a00` / `#86c400` terang, `#121417` / `#c6f24e` gelap mengikuti `prefers-color-scheme`, toggle bulan manual memakai token yang sama), font condensed uppercase untuk judul dan angka besar, latar solid tanpa gradien/shadow (flat), kartu `rounded-3xl` (24px), halaman awal terpusat 448px dengan judul tiga baris “MAKAN. / SURPLUS. / NAIK MASSA.”, dashboard kolom tunggal 768px, bottom nav tetap berisi Hari Ini / Makanan / Berat / Profil (log Latihan dibuka lewat kartu “Latihan” di dashboard).

## Teknologi

Frontend statis tanpa build step (`index.html` + `styles.css` + `app.js`), **tanpa backend dan tanpa database server**. Semua path aset relatif (`./styles.css`, `./app.js`) supaya jalan di subpath GitHub Pages `https://<username>.github.io/<repo>/`.

## Struktur file

```
bulking-tracker-hosting/
├── index.html                  # Aplikasi (pemilih profil, onboarding, dashboard, makan, berat, latihan, profil)
├── styles.css                  # Tema sage/lime ala versi Muse (terang + gelap), font condensed, kartu rounded-3xl, bottom nav
├── app.js                      # Semua logika: profil localStorage, kalkulator, log, grafik, export Excel, cadangan JSON
├── vercel.json                 # Alternatif deploy Vercel (bukan jalur utama)
├── .github/workflows/deploy-pages.yml   # Deploy otomatis ke GitHub Pages tiap push ke main
├── supabase-arsip/schema.sql   # ARSIP versi Supabase lama (tidak dipakai lagi, hanya disimpan sebagai arsip)
└── README.md                   # File ini
```

> **Arsip Supabase:** `supabase-arsip/schema.sql` adalah skema versi login lama — disimpan sebagai arsip, **tidak dipakai** oleh aplikasi ini. Tidak ada file `config.js` / `config.js.example` lagi di paket ini.
>
> ⚠️ **Secret key Supabase yang sempat bocor:** pada 9 Des 2026, Secret key Supabase sempat ter-commit ke repo publik di `config.js` (sudah dihapus dari repo). **Rotate Secret key itu di Supabase Dashboard → Settings → API Keys** bila belum dilakukan — key lama tidak boleh dipakai lagi.

---

## Langkah 1 — Buat repo GitHub baru & push semua file ini

1. Di GitHub, buat repository baru (misalnya `bulking-tracker`). Boleh publik atau privat — Pages gratis untuk keduanya.
2. Di komputermu, masuk ke folder paket ini lalu:
   ```bash
   git init
   git add .
   git commit -m "Bulking Tracker: versi tanpa login (localStorage)"
   git branch -M main
   git remote add origin https://github.com/<username>/bulking-tracker.git
   git push -u origin main
   ```
   Ganti `<username>` dengan username GitHub-mu dan `bulking-tracker` dengan nama repomu.

## Langkah 2 — Aktifkan GitHub Pages

1. Buka repo di GitHub → **Settings → Pages**.
2. Di **Build and deployment → Source**, pilih **GitHub Actions** (bukan “Deploy from a branch”).
3. Push apa pun ke branch `main` (atau jalankan workflow manual di tab **Actions**) — workflow `.github/workflows/deploy-pages.yml` akan men-deploy otomatis.
4. Tunggu sampai workflow hijau, lalu buka URL-mu:
   `https://<username>.github.io/<repo>/`

## Langkah 3 — Cara pakai (tanpa login)

1. Buka URL GitHub Pages-mu. Halaman awal menampilkan **“MAKAN. / SURPLUS. / NAIK MASSA.”** dan daftar profil di perangkat itu.
2. Buat profil pertama: isi **Nama tampilan** (misalnya `Pochiie`), klik **Buat profil**.
3. Lengkapi profil: umur, jenis kelamin, tinggi, berat awal, berat target, aktivitas → **Simpan & hitung targetku**.
4. Cek dashboard: target kalori tampil (misalnya 55 kg / 170 cm / 22 th, aktivitas sedang → ±2.637 kkal), BMI tampil dengan gauge berwarna.
5. Tambah makanan dari preset (misalnya “Ayam dada 100g”), catat berat, lalu di tab **Profil** klik **Download Excel (.xlsx)** — file harus berisi 4 sheet ber-styling rapi.
6. Uji laporan bulanan: di tab **Profil**, pastikan pemilih bulan terisi bulan berjalan, klik **Download Laporan Bulanan (.xlsx)** — file harus berisi 4 sheet; sheet Ringkasan Harian harus punya satu baris untuk setiap tanggal dalam bulan itu, termasuk hari tanpa data (0 kkal).
7. Uji pemisahan profil: di tab **Profil**, buat profil kedua (atau kembali ke halaman awal lewat **Ganti Profil**) → dashboard dan log-nya harus kosong, tidak melihat data profil pertama. Beralih kembali ke profil pertama → datanya kembali seperti semula.
8. Uji cadangan: di tab **Profil**, klik **Cadangkan data (.json)** dan simpan file-nya. Lalu (untuk tes) hapus profil atau bersihkan data browser, lalu **Pulihkan cadangan (.json)** dengan file tadi → profil dan datanya harus kembali.

## Pindah HP (cadangan JSON)

1. Di HP lama: tab **Profil → Cadangkan data (.json)** → simpan/kirim file `.json`-nya ke HP baru (mis. via chat/email/Drive).
2. Di HP baru: buka web Bulking Tracker → buat profil apa saja dulu (boleh nama apa saja) → tab **Profil → Pulihkan cadangan (.json)** → pilih file cadangan dari HP lama.
3. Profil dan semua datanya dari HP lama muncul di HP baru. Profil yang tadi dibuat untuk membuka web boleh dihapus setelahnya.

## Troubleshooting umum

| Gejala | Penyebab & perbaikan |
|---|---|
| Halaman putih / 404 di Pages | Pastikan Source Pages = **GitHub Actions**, workflow di tab Actions hijau, dan URL memakai `/<repo>/` di belakangnya. |
| Data hilang setelah hapus cache / ganti HP | Itu sifat penyimpanan lokal — data hanya ada di perangkat/browser itu. Pulihkan dari file cadangan JSON (lihat “Pindah HP”). Kalau tidak ada cadangan, data tidak bisa dikembalikan. |
| Excel tidak terunduh / pesan merah “Library Excel gagal dimuat” | ExcelJS dimuat dari CDN jsDelivr — periksa koneksi internet, lalu muat ulang halaman dan coba lagi. Aplikasi inti (profil, dashboard, log) tetap jalan tanpa CDN ini. |
| Laporan bulanan semua 0 / kosong | Itu normal kalau bulan yang dipilih belum ada log makan/berat — sheet Ringkasan Harian tetap menampilkan semua tanggal dengan 0. Pilih bulan yang ada datanya, atau isi log dulu lalu unduh lagi. |
| Tampilan berantakan di HP | Pastikan membuka URL Pages (bukan membuka `index.html` langsung dari file explorer tanpa server). |
| Profil kedua melihat data profil pertama | Seharusnya tidak terjadi — data tiap profil terpisah total di localStorage. Kalau terjadi, kirim screenshot daftar profil + dashboard-nya. |

## Alternatif: Vercel (bukan jalur utama)

Kalau suatu saat mau pindah dari GitHub Pages ke Vercel: import repo yang sama di [vercel.com](https://vercel.com) → **Add New → Project → Import**, Framework Preset **Other** (static site, tanpa build). File `vercel.json` di paket ini sudah disiapkan. Versi tanpa login ini tidak butuh environment variables apa pun.
