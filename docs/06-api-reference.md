# 06 — Referensi API

Semua endpoint berada di `app/api/**/route.ts` (Next.js Route Handlers), berformat JSON kecuali
disebutkan lain.

## 6.1 Konvensi

**Format respons**

```json
{ "success": true, "data": { } }
{ "success": false, "error": "Pesan kesalahan untuk pengguna." }
```

Validasi Zod yang gagal umumnya mengembalikan `400` dengan `errors` (field errors). Error tak terduga
ditangkap dan dikembalikan sebagai `500 "Terjadi kesalahan server."`.

**Tingkat otorisasi** (lihat `lib/guard.ts`)

| Label | Guard | Gagal |
|---|---|---|
| 🌐 Publik | — | — |
| 🔑 Login | `auth()` dengan role apa pun | 401 |
| 👤 Peserta | `requirePeserta()` — role peserta (akses boleh belum aktif) | 401 |
| ✅ Peserta aktif | `requirePesertaAktif()` — + `aksesAktifAt` terisi (cek DB) | 403 `"Akses peserta belum aktif."` |
| 🛡️ Admin | `requireAdmin()` — role admin di JWT | 401 `"Tidak terautentikasi."` |
| ⏱️ Cron | `Authorization: Bearer <CRON_SECRET>` | 503 bila secret kosong, 401 bila salah |

**Pembatas laju (in-memory, per proses, reset saat restart)**

| Lokasi | Batas |
|---|---|
| Login peserta (`lib/auth.ts`) | 5 gagal / 15 menit per email |
| Kupon (`lib/kupon.ts`) | 5 gagal / 15 menit per peserta |
| Lupa password (`lib/password-reset.ts`) | 3 permintaan / 15 menit per email & per IP |
| Ubah profil peserta (`lib/batas-percobaan.ts`) | 5 password lama salah / 15 menit |

---

## 6.2 Autentikasi

### `GET|POST /api/auth/[...nextauth]` 🌐
Handler NextAuth. Provider `credentials` (admin → peserta) dan `peserta` (khusus peserta; dipakai
auto-login setelah daftar). JWT berisi `id`, `role`, `aksesAktif`, `name`, `email`.

### `POST /api/auth/lupa-password` 🌐
| Body | `{ "email": string }` |
|---|---|
| Proses | Untuk setiap akun dengan email itu (admin dan/atau peserta yang punya password): token lama dibatalkan, token baru dibuat (hash SHA-256, 60 menit), email tautan dikirim. |
| Respons | **Selalu 200** `{success, message}` (mencegah enumerasi akun). 400 email tidak valid, 429 kena limit. |

### `GET /api/auth/reset-password?token=…` 🌐
Cek token (64 hex) masih valid → `200` atau `400 "Tautan tidak valid…"`.

### `POST /api/auth/reset-password` 🌐
| Body | `{ "token": string(64 hex), "password": string(8–72) }` |
|---|---|
| Proses | Klaim token secara atomik (`usedAt` null → now), hash bcrypt ke `admin_users`/`pendaftaran` sesuai `tipe`, batalkan token lain milik akun tsb. |
| Respons | 200 / 400 (kedaluwarsa/tidak valid) |

---

## 6.3 Pendaftaran (Publik)

### `GET /api/pendaftaran/cek-email?email=…` 🌐
→ `{ success, email, terdaftar: boolean, tersedia: boolean }`

### `POST /api/pendaftaran` 🌐
Body (`pendaftaranSchema`):

| Field | Aturan |
|---|---|
| `nama` | 1–255 |
| `jenisKelamin` | `laki_laki` \| `perempuan` |
| `pendidikan` | `SD` `SMP` `SMA/SMK` `D3` `S1` `S2` `S3` |
| `whatsapp` | regex `^\+?[0-9][0-9\s-]{6,24}$` |
| `email` | email valid |
| `provinsi`, `kecamatan`, `desa`, `alamat` | opsional |
| `kabupaten` | wajib (kota/daerah) |
| `status`, `ide` | wajib |
| `cerita`, `pendapatan`, `sumber` | opsional |
| `tujuan` | `string[]`, minimal 1 |
| `wilayah` | `jabodetabek` \| `luar_jabodetabek` \| `luar_negeri` |
| `password` | 8–72 |

Proses: cek email (409 `{field:"email"}` bila sudah ada) → simpan dengan password bcrypt, `tujuan`
JSON, `kodeBayar` baru, `batasBayarAt = now + 24 jam` → kirim (latar belakang) WA admin, email
pendaftaran, WA peserta. Respons `201 { success, id }`.

### `GET /api/status-join` 🌐
Daftar opsi Status Join (`value`, `label`, `warna`, `sistem`).

### `GET /api/wilayah/[...path]` 🌐
Proxy ke `https://wilayah.id/api/<path>` (segmen harus `^[\w.-]+$`). Cache 24 jam. 502 bila upstream mati.

---

## 6.4 Pembayaran Aktivasi (Peserta belum aktif)

### `POST /api/pembayaran/bukti` 👤
Unggah bukti transfer — **jalur utama** pembayaran aktivasi.

| Multipart | `metode` (`bank`), `namaChannel` (salah satu `BANK_OPTIONS`), `namaPengirim` (2–255), `bukti` (jpg/jpeg/png/webp ≤ 5 MB) |
|---|---|
| Ditolak bila | sudah aktif (409), ada pembayaran `menunggu`/`dikonfirmasi` (409), `batasBayarAt` lewat (403) |
| Proses | Simpan `storage/bukti-bayar/<uuid>.<ext>`, buat `pembayaran_konsultasi` (`menunggu`, `jumlah = harga + kode`), WA admin (dengan tautan bukti), email "bukti diterima", masukkan ke antrian AI. |
| Respons | `201 { message, data: { id, status } }` |

### `POST /api/pembayaran/kupon` 👤
| Body | `{ "kode": string }` (dinormalisasi huruf besar, spasi dihapus) |
|---|---|
| Proses (transaksi) | Cari kupon → `UPDATE kupon SET terpakai=terpakai+1 WHERE aktif AND terpakai<kuota AND belum kedaluwarsa` → buat `pemakaian_kupon` (unik per peserta) → aktifkan akses (`aksesVia="kupon"`, `aksesCatatan=kode`) → tolak otomatis pembayaran `menunggu`. |
| Respons | 200 sukses; 400 kupon tidak valid/habis; 409 sudah aktif / sudah pernah pakai kupon; 429 terlalu banyak percobaan |

---

## 6.5 Ruang Member (Peserta)

| Endpoint | Auth | Ringkas |
|---|---|---|
| `PUT /api/peserta/profil` | 👤 | Body `{nama, whatsapp, passwordLama?, passwordBaru?}`. Ganti password wajib password lama. → `{passwordDiganti}` |
| `POST /api/peserta/foto` | 👤 | Multipart `file` ≤ 2 MB, format dicek dari *magic bytes*. File lama dihapus. → `{fotoUrl}` |
| `DELETE /api/peserta/foto` | 👤 | Hapus foto profil |
| `POST /api/peserta/progres` | ✅ | `{aksi:"heartbeat", detik, persen}` atau `{aksi:"video"}` (tandai selesai) |
| `GET /api/peserta/konsultasi` | ✅ | `{videoSelesai, konsultasiSelesai, posisi, ijazahS1}` |
| `POST /api/peserta/konsultasi` | ✅ | `{posisi:"A"–"D", ijazahS1}` — D wajib S1. 403 bila video belum selesai, 409 bila posisi sudah diisi |
| `GET /api/peserta/jadwal` | ✅ | `{slots (kategori peserta), jadwal[], waitinglist}` |
| `POST /api/peserta/jadwal` | ✅ | `{tanggal, jam, catatan}` → pesan kursi; bila penuh → waiting list. `201 {jenis:"jadwal"|"waitinglist", id}` |
| `DELETE /api/peserta/jadwal?id=` | ✅ | Batalkan jadwal sendiri (status `batal`, `slotKey` null) |
| `POST /api/peserta/jadwal/otomatis` | ✅ | `{catatan}` → ambil slot kosong pertama kategori peserta, atau waiting list. Idempoten. |
| `GET /api/peserta/waitinglist` | ✅ | Status antrean sendiri |
| `POST /api/peserta/waitinglist` | ✅ | `{catatan}` → masuk antrean manual |
| `GET /api/peserta/pembayaran` | ✅ | Profil, progres, harga, ringkasan pembayaran terakhir |
| `POST /api/peserta/pembayaran` | ✅ | ⚠️ *Legacy* — duplikat `/api/pembayaran/bukti`, praktis tidak terjangkau (lihat bab 10) |

**Heartbeat video:** server menaikkan `videoPersen` (maks. 99) dan `videoPosisiDetik` hanya bila
lonjakan posisi masuk akal (`detik ≤ posisi_lama + detik_sejak_heartbeat_terakhir + 45`) — mencegah
peserta "melompat" ke akhir video. `aksi:"video"` menyetel `videoSelesaiAt` dan `videoPersen=100`.

**Prasyarat jadwal/waiting list:** video selesai (403) → posisi konsultasi sudah dipilih (409) → belum
punya jadwal aktif / belum di waiting list (409) → slot sesuai kategori (400).

---

## 6.6 File

| Endpoint | Auth | Catatan |
|---|---|---|
| `GET /api/video/[name]` | 🌐 | Streaming dengan HTTP Range (206/416), cache publik 1 tahun |
| `GET /api/thumbnail/[name]` | 🌐 | Cache publik |
| `GET /api/bukti-bayar/[name]` | 🔑 | Admin, atau peserta pemilik (lain → 403). Cache privat 1 jam |
| `GET /api/foto-profil/[name]` | 🔑 | Admin, atau peserta pemilik (lain → 404) |

Nama file divalidasi regex sebelum membaca disk.

---

## 6.7 Cron

### `POST /api/cron/pengingat-bayar` ⏱️
Memicu manual `jalankanPengingatBayar()` (yang juga berjalan otomatis tiap menit di server).
→ `{ success, diperiksa, terkirim, dilewati }`

```bash
curl -X POST https://bisnisdikorea.com/api/cron/pengingat-bayar \
  -H "Authorization: Bearer $CRON_SECRET"
```

---

## 6.8 Admin 🛡️

### Pendaftar
| Endpoint | Ringkas |
|---|---|
| `GET /api/pendaftaran` | List. Query: `page`, `limit` (1–10000, default 20), `search` (nama/email/WA), `event`, `kategori` (A–D), `meeting=1`, `sort` (`id`/`nama`/`email`/`provinsi`/`status`/`createdAt`), `order`. → `{data, total, totalSemua, totalMeeting, page, totalPages}` |
| `GET /api/pendaftaran/stats` | Statistik dashboard: total, hari/minggu/bulan ini (+ periode sebelumnya), top 10 provinsi, harian 75 hari (WIB), per status/ide/sumber/event, 5 terbaru |
| `GET /api/pendaftaran/export` | File **XLSX** (maks. 10.000 baris, 26 kolom), filter sama dengan list |
| `GET /api/pendaftaran/[id]` | Detail (tanpa password) + jadwal |
| `PATCH /api/pendaftaran/[id]` | `{eventStatus}` — set Status Join; `joinAt` diisi saat menjadi `join` |
| `DELETE /api/pendaftaran/[id]` | Hapus pendaftar (cascade ke jadwal, waiting list, pembayaran, kupon) |
| `POST /api/admin/pendaftaran/[id]/password` | Buat password acak 10 karakter → `{password}` (ditampilkan sekali) |
| `GET /api/admin/pendaftaran/generate-akun` | Jumlah pendaftar tanpa akun |
| `POST /api/admin/pendaftaran/generate-akun` | Beri password default ke semua pendaftar tanpa password (⚠️ lihat bab 10) |
| `POST /api/admin/pendaftaran/akses` | `{ids[1..1000], aksi:"aktifkan"|"cabut", catatan?}` — aktivasi/cabut akses massal (`aksesVia="manual"`), email notifikasi saat aktifkan |

### Pembayaran
| Endpoint | Ringkas |
|---|---|
| `GET /api/admin/pembayaran?status=&search=` | List + hitungan per status (`all`, `menunggu`, `dikonfirmasi`, `ditolak`) |
| `GET /api/admin/pembayaran/count` | Jumlah `menunggu` (badge menu) |
| `PUT /api/admin/pembayaran/[id]` | `{status:"dikonfirmasi"|"ditolak", catatan}` (catatan wajib saat tolak) → `verifikasiPembayaran()`; notifikasi hanya bila status berubah. → `{data, emailTerkirim}` |
| `GET /api/admin/pembayaran/antrian-ai` | `{aktif, antrian[], riwayat[≤10]}` |

### Jadwal & Waiting List
| Endpoint | Ringkas |
|---|---|
| `GET /api/admin/jadwal` | Maks. 500 jadwal peserta |
| `PATCH /api/admin/jadwal/[id]` | `{status}` — `batal`/`ditolak` melepas kursi; status aktif mengalokasikan kursi lagi (409 bila penuh) |
| `GET /api/admin/jadwal/slot` | Semua slot + `terisi`, `sisa` |
| `POST /api/admin/jadwal/slot` | `{kategori, tanggal (≥ hari ini WIB), jam, kuota 1–50}`; 409 duplikat |
| `PATCH /api/admin/jadwal/slot/[id]` | Ubah sebagian + `aktif`; tolak bila kuota < terisi, ganti kategori saat terisi, tanggal lampau |
| `DELETE /api/admin/jadwal/slot/[id]` | Hanya bila tidak ada peserta aktif |
| `GET /api/admin/jadwal/slot/[id]/peserta?search=&page=` | Kandidat peserta (belum punya jadwal aktif), 20/halaman |
| `POST /api/admin/jadwal/slot/[id]/peserta` | `{pendaftaranIds[≤50]}` — tambah manual ke slot (tanpa prasyarat video), waiting list → `ditambahkan`. → `{berhasil[], gagal[]}` |
| `GET /api/admin/waitinglist` | Semua antrean |

### Kupon
| Endpoint | Ringkas |
|---|---|
| `GET /api/admin/kupon` | Semua kupon |
| `POST /api/admin/kupon` | `{kode? (kosong = auto 8 karakter), kuota 1–100000, berlakuSampai? YYYY-MM-DD, catatan?}` |
| `GET /api/admin/kupon/[id]` | Riwayat pemakaian |
| `PUT /api/admin/kupon/[id]` | `{aktif?, kuota? (≥ terpakai), berlakuSampai?, catatan?}` |
| `DELETE /api/admin/kupon/[id]` | Hanya bila belum terpakai |

### Status Join
| Endpoint | Ringkas |
|---|---|
| `GET/POST /api/admin/status-join` | List / tambah `{label, warna}` (value = slug otomatis) |
| `PATCH /api/admin/status-join/[id]` | `{arah:"naik"|"turun"}` atau `{label?, warna?}` |
| `DELETE /api/admin/status-join/[id]` | Ditolak untuk status sistem atau yang masih dipakai |

### Konten & Video
| Endpoint | Ringkas |
|---|---|
| `GET/PUT /api/admin/konten` | Video URL, arahan (≤ 1000), daftar jam |
| `POST /api/admin/video` | Multipart `file` (mp4/webm/ogg/mov/m4v ≤ 200 MB), `arahan?`, `tujuan?` (`materi` = hanya kembalikan URL) |
| `PUT /api/admin/video` | `{videoUrl (YouTube/Vimeo), arahan}` |
| `DELETE /api/admin/video` | Hapus video utama |
| `POST /api/admin/video/chunk` | Multipart `uploadId` (UUID), `index`, `total ≤ 100`, `nama`, `chunk ≤ 10 MB` → append ke `storage/video/tmp/` |
| `DELETE /api/admin/video/chunk?uploadId=` | Batalkan upload |
| `POST /api/admin/video/finalize` | `{uploadId, nama, arahan, total, tujuan?}` → pindahkan file final |
| `POST/DELETE /api/admin/video/thumbnail` | Thumbnail (jpg/png/webp ≤ 5 MB) |
| `PUT /api/admin/video/materi` | `{materi:[{judul, deskripsi, url, thumbnail}]}` (≤ 50); file yang tidak lagi direferensikan dihapus |
| `GET /api/admin/video-tracking?search=&status=` | Laporan tonton |
| `GET /api/admin/video-tracking/export?format=csv|xlsx` | Ekspor laporan (waktu WIB) |

### Pengaturan & Integrasi
| Endpoint | Ringkas |
|---|---|
| `GET/PUT /api/admin/pengaturan` | `{umum, grupKonsultasi, harga, rekening{bankNama, bankNo, bankAtasNama}}` — update parsial |
| `GET/PUT/POST /api/admin/email` | GET pengaturan (`hasPassword`); PUT simpan (aktifkan butuh host, user, from, password); POST `{to}` uji kirim |
| `GET /api/admin/whatsapp` | Status koneksi, QR (data URL), pengaturan notifikasi |
| `POST /api/admin/whatsapp` | `{action:"connect"|"disconnect"|"test", numbers?}` |
| `PUT /api/admin/whatsapp` | `{enabled, numbers[≤5], pesanPeserta?, pesanLunas?, pesanHabis?}` |
| `GET/PUT /api/admin/profile` | Profil admin; ganti password butuh password lama |
