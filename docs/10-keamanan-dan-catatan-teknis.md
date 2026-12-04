# 10 — Keamanan, Utang Teknis & Rekomendasi

Bab ini mencatat kontrol keamanan yang sudah ada, temuan dari peninjauan kode (per 4 Desember 2026),
dan rekomendasi perbaikan. Temuan **belum diperbaiki** — dokumentasi ini hanya mencatatnya.

## 10.1 Kontrol Keamanan yang Sudah Ada

| Area | Kontrol |
|---|---|
| Password | bcrypt (seed admin cost 12); peserta 8–72 karakter |
| Sesi | JWT bertanda tangan `NEXTAUTH_SECRET`; role divalidasi di middleware |
| Otorisasi | 3 lapis: middleware → layout server → guard API; akses member dicek ulang ke DB tiap request |
| Brute force | Login peserta, kupon, profil, lupa password dibatasi (in-memory) |
| Reset password | Token acak 32 byte, hanya hash SHA-256 disimpan, 60 menit, sekali pakai, respons anti-enumerasi |
| Rahasia di DB | Password SMTP dienkripsi AES-256-GCM |
| Upload | Whitelist ekstensi & ukuran, nama file UUID, regex nama saat dibaca (anti *path traversal*); foto profil cek *magic bytes* |
| File privat | Bukti bayar & foto profil hanya untuk admin/pemilik |
| Konkurensi | Kursi jadwal UNIQUE `slotKey`; kuota kupon via `UPDATE … WHERE terpakai < kuota`; pengingat diklaim atomik |
| AI | Keputusan di kode, bukan di model; instruksi dalam gambar diabaikan; AI tidak bisa menolak |
| SEO | `/admin` & `/api` di-*noindex* |

## 10.2 Temuan (Prioritas Tinggi → Rendah)

### 🔴 Tinggi

1. **Kredensial tersimpan di `DEPLOYMENT.md`.** File yang di-commit memuat baris berisi password
   aplikasi email. Segera **cabut/ganti password tersebut**, hapus barisnya, dan pertimbangkan
   membersihkan riwayat Git bila repository pernah dibagikan.
2. **Login admin tanpa pembatas percobaan.** Di `lib/auth.ts`, pengecekan admin dilakukan sebelum
   `isLocked()` dan kegagalan hanya dicatat bila email milik peserta → password admin bisa ditebak
   tanpa batas. *Rekomendasi:* terapkan lock per email & per IP untuk semua percobaan.
3. **Password default bersama** `bisniskorea2026` di
   `app/api/admin/pendaftaran/generate-akun/route.ts`. Siapa pun yang tahu email peserta lama bisa
   masuk. *Rekomendasi:* password acak per akun (seperti reset password per peserta) atau kirim tautan
   atur-password via email.
4. **Menolak pembayaran selalu mencabut akses** (`lib/pembayaran-verifikasi.ts`), walau akses berasal
   dari kupon/manual atau pembayaran lain yang sudah dikonfirmasi; juga mengosongkan `konsultasiAt`.
   *Rekomendasi:* saat `ditolak`, hanya cabut akses bila `aksesVia = "pembayaran"` dan tidak ada
   pembayaran lain yang `dikonfirmasi`.

### 🟠 Sedang

5. **Video & thumbnail publik.** `/api/video/[name]` dan `/api/thumbnail/[name]` tidak memerlukan login
   dan di-*cache* publik — materi member bisa diakses siapa pun yang memiliki URL-nya.
6. **`requireAdmin()` hanya mempercayai JWT.** Admin yang dihapus tetap punya akses sampai token kedaluwarsa.
7. **Tidak ada rate limit pada `POST /api/pendaftaran`** — tiap pendaftaran memicu WA admin, WA peserta,
   dan email → bisa disalahgunakan untuk spam. `cek-email` memungkinkan enumerasi email (by design).
8. **Email peserta tidak UNIQUE di DB.** Hanya dicek `findFirst` → *race condition* bisa membuat
   duplikat; login memakai baris pertama yang ditemukan.
9. **Bukti transfer tidak dicek isi file** (hanya ekstensi); batas 5 MB dicek setelah seluruh body
   di-*buffer*. Upload video/thumbnail mempercayai MIME dari klien.
10. **Upload chunk mengabaikan `index`** — chunk yang dikirim ulang/tidak berurutan merusak file;
    `finalize` tidak memverifikasi jumlah chunk. File `tmp/` yang ditinggalkan tidak dibersihkan otomatis.
11. **Rate limit berbasis `x-forwarded-for` mentah** (bisa dipalsukan) dan semua limiter hanya di memori.
12. **Injeksi formula CSV/XLSX** — nilai input pengguna (nama, cerita) yang diawali `=`, `+`, `-`, `@`
    tidak dinetralkan saat ekspor.

### 🟡 Rendah / Kualitas Kode

13. `POST /api/peserta/pembayaran` — kode *legacy* yang praktis tidak terjangkau (butuh peserta aktif
    tetapi menolak bila `konsultasiAt` terisi); duplikat `/api/pembayaran/bukti`. Kandidat dihapus.
14. `DELETE /api/pendaftaran/[id]` untuk id yang tidak ada → 500 (seharusnya 404); file foto/bukti di
    disk tidak ikut dihapus.
15. `GET /api/pendaftaran` dengan query tidak valid → 500 (pakai `safeParse` → 400).
16. Admin bisa mengganti email tanpa password saat ini; panjang minimal password admin 6 vs peserta 8.
17. `PATCH /api/admin/jadwal/[id]` mengaktifkan ulang jadwal tanpa cek slot aktif/belum lewat.
18. Beberapa handler tanpa `try/catch` (`video-tracking/export`, `pembayaran/antrian-ai`).
19. Perbandingan `CRON_SECRET` tidak *constant-time* (minor).
20. Pengaturan "Grup Jadwal Konsultasi Online" disimpan tetapi tidak ditampilkan ke peserta.
21. `PUT /api/admin/konten` dapat mengganti video tanpa menghapus file lama (file yatim).
22. Kode mati: `lib/schema.sql`, `lib/types.ts` (sebagian), komponen `Jumbotron`, `Schedule`,
    `WebsiteIntro`, `data/sesi.ts`, provider `peserta` duplikat logika `credentials`, variabel env `DB_*`
    dan `NEXT_PUBLIC_WA_GROUP_URL`, tabel afiliasi (dipertahankan sengaja).
23. **Belum ada test otomatis** dan belum ada `.env.example`.

## 10.3 Keterbatasan Arsitektur

- **Single instance**: sesi WhatsApp, antrian AI, timer, dan rate limiter ada di memori proses →
  tidak bisa *scale-out* horizontal tanpa memindahkan state ke Redis/DB dan memisahkan worker WA.
- **WhatsApp tidak resmi** (Baileys): risiko pemblokiran nomor & perubahan protokol.
- **Penyimpanan file lokal**: tidak tahan kerusakan disk; pertimbangkan object storage (S3-compatible)
  untuk `storage/`.

## 10.4 Roadmap Perbaikan yang Disarankan

| Prioritas | Tindakan |
|---|---|
| Segera | Ganti & hapus kredensial di `DEPLOYMENT.md`; rate-limit login admin; ganti password default generate-akun |
| Jangka pendek | Perbaiki logika tolak-pembayaran; proteksi `/api/video` untuk peserta aktif; rate-limit pendaftaran; UNIQUE email (setelah membersihkan duplikat) |
| Jangka menengah | Validasi *magic bytes* bukti; perbaiki upload chunk (tulis per indeks, verifikasi); netralisasi formula ekspor; `.env.example` |
| Berkelanjutan | Test otomatis untuk `pembayaran-verifikasi`, `kupon`, `jadwal-peserta`, `ai-screening`; hapus kode mati; logrotate & monitoring uptime |
