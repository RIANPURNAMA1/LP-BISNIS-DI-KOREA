# 09 — Deployment & Operasional

Topologi produksi: **Ubuntu VPS → Nginx (TLS, reverse proxy) → PM2 (fork, 1 instance) → Next.js
`:3002` → MySQL lokal**, dengan Cloudflare sebagai DNS/proxy di depan.

```mermaid
flowchart LR
    U[Pengguna] --> CF[Cloudflare DNS/Proxy]
    CF --> NX[Nginx :443<br/>Certbot TLS]
    NX --> PM[PM2 bisnis-korea<br/>next start :3002]
    PM --> DB[(MySQL :3306 lokal)]
    PM --> ST[(storage/ & .wa-session/)]
```

> Panduan langkah demi langkah yang lebih rinci (instalasi paket, MySQL, Nginx, Certbot, firewall) ada
> di [`DEPLOYMENT.md`](../DEPLOYMENT.md). Bab ini merangkum hal-hal yang **wajib** diperhatikan.

## 9.1 Persyaratan Server
- Ubuntu LTS, Node.js 20, PM2, Nginx, MySQL 8, Certbot.
- RAM ≥ 1 GB (disarankan 2 GB; build Next.js dan upload video cukup berat).
- Disk cukup untuk `storage/video` (video hingga 200 MB per file).

## 9.2 Deploy Pertama (ringkas)

```bash
mkdir -p /var/www/bisnis-korea && cd /var/www/bisnis-korea
git clone <REPO_URL> .
npm ci
nano .env && chmod 600 .env           # lihat 03-instalasi-dan-konfigurasi.md
npx prisma generate
npx prisma migrate deploy
npx prisma db seed                     # sekali saja, buat admin
npm run build
pm2 start ecosystem.config.js && pm2 save && pm2 startup
```

`ecosystem.config.js`:

```js
module.exports = {
  apps: [{
    name: "bisnis-korea",
    cwd: "/var/www/bisnis-korea",
    script: "npm",
    args: "run start",
    env: { NODE_ENV: "production", PORT: 3002 },
    instances: 1,          // WAJIB 1 — sesi WhatsApp & state in-memory
    exec_mode: "fork",     // JANGAN cluster
    autorestart: true,
    max_memory_restart: "1G",
    time: true,
  }],
};
```

## 9.3 Nginx

```nginx
server {
    server_name bisnisdikorea.com www.bisnisdikorea.com;

    client_max_body_size 210M;        # upload video (batas aplikasi 200 MB)
    client_body_timeout 300s;
    proxy_request_buffering off;

    location / {
        proxy_pass http://127.0.0.1:3002;
        proxy_http_version 1.1;
        proxy_set_header Host $host;
        proxy_set_header X-Real-IP $remote_addr;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;
        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection "upgrade";
        proxy_connect_timeout 300s;
        proxy_send_timeout 300s;
        proxy_read_timeout 300s;
    }
    # listen 443 ssl ... (dikelola Certbot)
}
```

Firewall: buka hanya `OpenSSH`, `80`, `443`. **Jangan** buka `3002` dan `3306` ke publik.

## 9.4 Update / Redeploy

```bash
cd /var/www/bisnis-korea
git pull
npm ci
npx prisma generate
npx prisma migrate deploy
npm run build            # jika gagal, JANGAN restart — versi lama tetap jalan
pm2 restart bisnis-korea --update-env
pm2 logs bisnis-korea --lines 100
```

Checklist setelah deploy:
- [ ] `/`, `/daftar`, `/login` terbuka.
- [ ] Login admin berhasil, dashboard memuat statistik.
- [ ] Notifikasi WA berstatus **Terhubung** (restart memulihkan sesi otomatis).
- [ ] Uji kirim email dari `/admin/email`.
- [ ] `robots.txt` & `sitemap.xml` memakai domain HTTPS.

## 9.5 Data yang Harus Dibackup

| Data | Lokasi | Catatan |
|---|---|---|
| Database | MySQL `bisnis_korea` | `mysqldump --single-transaction bisnis_korea \| gzip > backup_$(date +%F).sql.gz` |
| File unggahan | `storage/` (video, bukti-bayar, foto-profil, thumbnail) | Tidak ada di Git! |
| Sesi WhatsApp | `.wa-session/` | Opsional; tanpa ini cukup scan QR ulang |
| Konfigurasi | `.env`, `ecosystem.config.js`, konfigurasi Nginx | Simpan di tempat aman |

Contoh cron backup harian (crontab root):

```cron
0 2 * * * mysqldump --single-transaction bisnis_korea | gzip > /root/backup/db_$(date +\%F).sql.gz
30 2 * * * tar czf /root/backup/storage_$(date +\%F).tgz -C /var/www/bisnis-korea storage
0 3 * * * find /root/backup -mtime +14 -delete
```

Simpan salinan di luar VPS dan **uji restore** secara berkala.

## 9.6 Monitoring & Log

- `pm2 status`, `pm2 logs bisnis-korea` — awalan log penting:
  `[wa]` (WhatsApp), `[email]`, `[ai-screening]`, `[pengingat-bayar]`, `[unhandledRejection]`.
- Rekomendasi: pasang `pm2 install pm2-logrotate` agar log tidak memenuhi disk.
- Pantau ruang disk `storage/video` dan `storage/video/tmp` (sisa upload chunk yang gagal).

## 9.7 Troubleshooting

| Gejala | Penyebab umum | Solusi |
|---|---|---|
| 502 Bad Gateway | Proses PM2 mati / port salah | `pm2 status`, `pm2 logs`, `ss -lntp \| grep 3002` |
| `/admin` redirect terus | `NEXTAUTH_URL`/`AUTH_URL` masih `localhost`, cookie lama | Isi domain produksi, hapus cookie, `pm2 restart --update-env` |
| `/api/pendaftaran/stats` 500 | Hasil build lama/DB tidak terjangkau | `rm -rf .next && npm run build`, cek `DATABASE_URL` |
| Upload video macet di persentase tertentu | Cloudflare (batas ~100 MB, timeout ~100 dtk), Nginx, memori PM2 | Upload chunk sudah otomatis > 20 MB; set Nginx seperti 9.3; sementara ubah DNS ke *DNS only* atau pakai link YouTube; naikkan `max_memory_restart` |
| Kode 413 / 504 saat upload | Batas body / timeout proxy | Lihat 9.3 |
| Bukti bayar / video tidak tampil | Folder `storage/*` tidak bisa ditulis user PM2 | `chown -R <user> storage` |
| WA terputus terus | Sesi dipakai di dua tempat / dua instance PM2 | Pastikan 1 instance; Logout & scan ulang |
| Email tidak terkirim | SMTP salah, atau `AUTH_SECRET` berubah (password SMTP tak bisa didekripsi) | Isi ulang password SMTP di `/admin/email`, uji kirim |
| AI tidak menyetujui apa pun | `OPENAI_API_KEY` kosong / rekening tujuan di Pengaturan salah | Cek modal Antrian AI & catatan `[AI]` |
| Variabel `NEXT_PUBLIC_*` tidak berubah | Dibakar saat build | Build ulang |

## 9.8 SEO & Search Console
- Isi `NEXT_PUBLIC_SITE_URL` dan `NEXT_PUBLIC_GOOGLE_SITE_VERIFICATION`, build ulang.
- Periksa `/robots.txt` (memblokir `/admin` dan `/api`) dan `/sitemap.xml` (`/`, `/daftar`).
- Header `X-Robots-Tag: noindex, nofollow` dipasang untuk `/admin/*` dan `/api/*` (`next.config.mjs`).
