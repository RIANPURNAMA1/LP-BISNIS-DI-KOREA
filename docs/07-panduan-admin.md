# 07 — Panduan Admin

Login di `/login` memakai akun admin. Semua menu dibungkus `components/AdminShell.tsx`: sidebar (ikon di
desktop, *drawer* di mobile), kotak pencarian "Cari pendaftar…" di header, dan menu pengguna
(Profil, Website, Logout).

Urutan menu: **Dashboard · Data Pendaftar · Pembayaran · Kupon · Jadwal Konsultasi · Kelola Video ·
Tracking Video · Pengaturan · Notifikasi WA · Notifikasi Email · Profil**.

Menu Pembayaran menampilkan *badge* jumlah bukti `menunggu` (diperbarui tiap 30 detik, saat jendela
difokuskan, dan setelah aksi verifikasi).

---

## 7.1 Dashboard (`/admin`)
- Kartu KPI: total pendaftar, hari ini, minggu ini, bulan ini — dengan perbandingan periode sebelumnya
  dan *sparkline*.
- Grafik tren 7/14/30 hari, daftar pendaftar terbaru.
- Donat: status pendaftar, kesiapan bisnis, keikutsertaan event.
- "Peserta berdasarkan status event" per tab Status Join, dengan tautan wa.me dan "Lihat semua".
- Peringkat asal daerah/negara dan sumber informasi.

## 7.2 Data Pendaftar (`/admin/pendaftaran`)

**Tab:** Semua pendaftar · Konsultasi lanjutan (yang sudah konfirmasi posisi) · Waitinglist.

**Filter:** pencarian (nama/email/WA), kategori A–D, status event (dari tautan dashboard).

**Kolom utama:** nama, WhatsApp, email, wilayah, domisili, pekerjaan, **Akses** (Aktif/Terkunci),
**Status Join Program** (bisa diubah langsung), ide bisnis, income, tujuan, sumber, tanggal daftar,
posisi & jadwal konsultasi.

**Aksi per baris:** Aktifkan/Cabut akses · Detail · Hapus.
**Aksi massal:** Aktifkan/Cabut akses · Ekspor CSV terpilih · Hapus.
**Toolbar:**
- **Generate Akun** — memberi akun ke pendaftar lama yang belum punya password, lalu membuat PDF daftar
  akun. ⚠️ Semua akun mendapat password default yang sama; minta peserta segera menggantinya
  (lihat [bab 10](10-keamanan-dan-catatan-teknis.md)).
- **Kelola Status** — tambah/ubah label & warna/urutkan/hapus opsi Status Join (status sistem
  "Belum ikut" dan "Sudah join bisnis" tidak bisa dihapus; status yang masih dipakai tidak bisa dihapus).
- **Export CSV** (di browser, maks. 10.000 baris) dan **Export Excel** (server, XLSX).

> **Hapus pendaftar bersifat permanen** dan ikut menghapus jadwal, waiting list, pembayaran, dan
> pemakaian kupon milik peserta tersebut.

### Detail Pendaftar (`/admin/pendaftaran/[id]`)
- **Akses Peserta:** status, sumber akses (Pembayaran/Kupon/Manual), tanggal, catatan; aktifkan dengan
  catatan atau cabut.
- **Reset Password:** membuat password acak baru yang ditampilkan **sekali** (salin & kirim ke peserta).
- Data diri, alamat & grup, cerita bisnis, profil & kesiapan, tujuan, konsultasi lanjutan
  (posisi, ijazah S1, jadwal), Status Join, sumber informasi.

## 7.3 Pembayaran (`/admin/pembayaran`)

**Tab:** Semua · Menunggu · Dikonfirmasi · Ditolak (dengan jumlah). Cari berdasarkan nama/email/pengirim.

**Prosedur verifikasi manual:**
1. Klik **Lihat bukti**.
2. Cocokkan dengan mutasi rekening: **nominal harus persis** (harga + 2 digit kode unik), nama pengirim, bank.
3. **Konfirmasi** → akses peserta aktif, email & WA "lunas" terkirim. Notifikasi menunjukkan apakah email
   berhasil; bila gagal, periksa pengaturan SMTP.
4. Atau **Tolak** dengan alasan (wajib) → peserta menerima email berisi alasan dan bisa unggah ulang.

**Antrian AI:** modal yang menampilkan bukti yang sedang antri/diperiksa AI dan 10 hasil terakhir
("Dikonfirmasi AI", "Perlu cek manual", "AI gagal"). Bukti yang tidak lolos AI tetap berstatus
`menunggu` dengan catatan `[AI] perlu cek manual: …` di kolom Catatan Admin.

> ⚠️ Menolak pembayaran juga **mencabut akses** peserta tersebut, walaupun aksesnya berasal dari jalur
> lain (kupon/manual). Hindari menolak bukti milik peserta yang sudah aktif.

## 7.4 Kupon (`/admin/kupon`)
- **Buat kupon:** kode (kosong = dibuat otomatis 8 karakter, tanpa huruf/angka yang mirip seperti O/0, I/1),
  kuota, berlaku sampai (akhir hari WIB), catatan.
- **Daftar:** filter Semua/Aktif/Habis/Kedaluwarsa/Nonaktif; salin kode; lihat riwayat pemakai;
  ubah kuota (tidak boleh di bawah jumlah terpakai), masa berlaku, catatan; aktifkan/nonaktifkan.
- Kupon yang sudah dipakai tidak bisa dihapus — nonaktifkan saja.

## 7.5 Jadwal Konsultasi (`/admin/jadwal`)

**Tab Slot jadwal**
1. Tambah slot: kategori A–D, tanggal (≥ hari ini), jam WIB, kuota (1–50, default 5).
2. Kartu slot menampilkan bar terisi/kuota dan status Aktif/Nonaktif.
3. Aksi: **Peserta** (lihat yang terdaftar), **Ubah**, **Aktifkan/Nonaktifkan**, **Hapus**.
4. **Tambah peserta manual** (slot aktif): cari pendaftar yang belum punya jadwal aktif (badge kategori,
   waitinglist, belum aktif), pilih banyak sekaligus. Tidak memerlukan prasyarat video. Waiting list
   peserta tersebut otomatis berstatus `ditambahkan`.

Aturan: slot yang sudah terisi tidak bisa dihapus atau diganti kategorinya (nonaktifkan saja); kuota
tidak boleh lebih kecil dari jumlah peserta saat ini.

**Tab Waitinglist:** daftar antrean (nama, kontak, catatan, kategori, status). Hubungi peserta lalu
tambahkan ke slot baru.

## 7.6 Kelola Video (`/admin/video`)
- **Video pengarahan (wajib):** unggah file (MP4/WebM/OGG/MOV/M4V, maks. 200 MB; > 20 MB otomatis
  dipotong 5 MB per bagian) **atau** tempel link YouTube/Vimeo. Thumbnail opsional (≤ 5 MB, saran 1280×720).
- **Video lanjutan:** hingga 50 item (judul wajib, deskripsi, sumber, thumbnail), urutkan naik/turun,
  simpan sekaligus. Terbuka bagi peserta setelah video wajib selesai.
- **Teks arahan:** maks. 1000 karakter, tampil sebagai "Catatan dari admin" di Ruang Member.

> Jika upload besar gagal di VPS, lihat troubleshooting upload di [09-deployment-dan-operasional.md](09-deployment-dan-operasional.md).

## 7.7 Tracking Video (`/admin/video-tracking`)
- Ringkasan: total peserta aktif, sedang menonton (heartbeat < 60 detik), belum mulai, belum selesai, selesai.
- Filter status + pencarian; diperbarui tiap 7 detik saat tab terlihat.
- Ekspor CSV / XLSX.

## 7.8 Pengaturan (`/admin/pengaturan`)
- **Grup WhatsApp:** link "Korea Bisnis Klub" (tampil ke semua peserta aktif) dan
  "Grup Jadwal Konsultasi Online" (saat ini **belum ditampilkan** di Ruang Member).
- **Harga & Rekening:** harga aktivasi (berlaku untuk peserta yang belum mengirim bukti), nama bank,
  nomor rekening, atas nama. **Nomor rekening wajib benar** — dipakai AI untuk mencocokkan bukti.

## 7.9 Notifikasi WhatsApp (`/admin/notifikasi`)

**Tab Koneksi**
1. Klik **Hubungkan** → muncul QR.
2. Di HP: WhatsApp › Perangkat tertaut › Tautkan perangkat → scan QR.
3. Status menjadi **Terhubung**; sesi bertahan walau server restart.
4. **Uji kirim** ke nomor tertentu. **Logout/Hapus** memutus sesi & mematikan notifikasi.

**Tab Notifikasi & pesan**
- Saklar notifikasi admin (pendaftar baru, bukti pembayaran masuk, jadwal, waiting list).
- Nomor admin penerima (maks. 5, format `08…` atau `+62…`).
- Template pesan peserta (pendaftaran, lunas, waktu habis) dengan variabel yang bisa diklik, pratinjau
  langsung, dan "Kembalikan ke bawaan".

> Gunakan nomor WhatsApp khusus bisnis; pengiriman massal dapat membuat nomor diblokir.

## 7.10 Notifikasi Email (`/admin/email`)
- **Akun pengirim (SMTP):** host, port, secure (465), user, password (kosongkan untuk mempertahankan yang
  tersimpan), nama & email pengirim. Untuk Gmail gunakan *App Password*. Bila domain pengirim berbeda
  dengan akun SMTP, email dikirim dari akun SMTP dengan Reply-To ke alamat pengirim.
- **Isi email:** template pendaftaran (tombol "Login di sini" ditambahkan otomatis) dan konfirmasi
  pembayaran (rincian pembayaran ditambahkan otomatis). Variabel `{nama}`.
- **Pratinjau & uji:** kirim email uji ke alamat tertentu.

## 7.11 Profil (`/admin/profil`)
Ubah nama & email (header diperbarui langsung) dan password (wajib password saat ini, minimal 6 karakter).

> Menambah admin baru saat ini hanya bisa lewat seed/DB (`npx prisma db seed` dengan
> `ADMIN_EMAIL`/`ADMIN_PASSWORD` berbeda, atau Prisma Studio dengan password hash bcrypt).

---

## 7.12 SOP Harian (Rekomendasi)

| Waktu | Tugas |
|---|---|
| Pagi | Cek badge Pembayaran → verifikasi bukti `menunggu` yang tidak lolos AI. |
| Pagi | Cek status koneksi WhatsApp di Notifikasi WA. |
| Harian | Tinjau tab Waitinglist; buka slot baru di Jadwal bila antrean menumpuk. |
| Harian | Tindak lanjuti peserta yang batas bayarnya habis (mereka diarahkan menghubungi admin). |
| Mingguan | Pastikan slot jadwal untuk minggu berikutnya sudah dibuka per kategori A–D. |
| Mingguan | Ekspor data pendaftar sebagai arsip; cek kuota kupon yang beredar. |
