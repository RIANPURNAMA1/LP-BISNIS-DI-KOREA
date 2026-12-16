import { prisma } from "@/lib/db";

/**
 * Funnel link member KAT SM: tahap perjalanan calon peserta di situs BDK.
 * Klik link dicatat KAT SM; kirim form & bayar ada di tabel pendaftaran. Di sini hanya tahap di tengahnya.
 * Tidak menyimpan data pribadi: hanya ID acak pengunjung (vid), kode member, halaman, sumber, perangkat.
 *
 * Ditulis dengan SQL langsung (bukan prisma.funnelEvent) supaya tetap jalan walau server
 * belum di-restart setelah `prisma generate`.
 */
export const TAHAP_FUNNEL = ["lihat_lp", "klik_daftar", "buka_form", "mulai_isi"] as const;
export type TahapFunnel = (typeof TAHAP_FUNNEL)[number];
export const isTahapFunnel = (v: unknown): v is TahapFunnel => typeof v === "string" && (TAHAP_FUNNEL as readonly string[]).includes(v);

/** Data mentah disimpan 90 hari, lalu dihapus otomatis. */
export const SIMPAN_HARI = 90;

const WIB_MS = 7 * 3600_000;
/** Awal hari ini (00.00 WIB) dalam UTC. */
function awalHariWib(now = Date.now()) {
  const d = new Date(now + WIB_MS);
  d.setUTCHours(0, 0, 0, 0);
  return new Date(d.getTime() - WIB_MS);
}

export function perangkatDariUa(ua: string | null): string {
  const s = (ua ?? "").toLowerCase();
  if (/ipad|tablet|(android(?!.*mobile))/.test(s)) return "tablet";
  if (/mobi|iphone|android/.test(s)) return "mobile";
  return "desktop";
}

// Pencatat jalan lewat JavaScript, jadi preview link (WA/FB/Telegram) memang tidak ikut terhitung.
// Ini hanya menyaring robot yang menjalankan JS. Jangan blokir "WhatsApp"/"Instagram": browser di dalam aplikasi itu pengunjung asli.
const BOT_RE = /bot\b|crawl|spider|slurp|headless|lighthouse|pagespeed|curl|wget|python|axios/i;
export const isBot = (ua: string | null) => !ua || BOT_RE.test(ua);

/** Batas wajar per IP (in-memory): 120 kejadian / 10 menit. */
const jejakIp = new Map<string, { n: number; mulai: number }>();
export function terlaluBanyak(ip: string) {
  const now = Date.now();
  const c = jejakIp.get(ip);
  if (!c || now - c.mulai > 10 * 60_000) {
    jejakIp.set(ip, { n: 1, mulai: now });
    if (jejakIp.size > 5000) jejakIp.clear();
    return false;
  }
  c.n += 1;
  return c.n > 120;
}

/**
 * Catat satu tahap. Satu pengunjung dihitung sekali per tahap per member per hari (WIB),
 * jadi refresh / bolak-balik halaman tidak menggandakan angka. Hasil true = tercatat baru.
 */
export async function catatFunnel(d: { ref: string; vid: string; tahap: TahapFunnel; halaman: string | null; utm: string | null; perangkat: string }) {
  const sejak = awalHariWib();
  const ada = await prisma.$queryRaw<{ id: number }[]>`
    SELECT id FROM funnel_event WHERE vid = ${d.vid} AND tahap = ${d.tahap} AND katsm_ref = ${d.ref} AND created_at >= ${sejak} LIMIT 1`;
  if (ada.length) return false;
  await prisma.$executeRaw`
    INSERT INTO funnel_event (katsm_ref, vid, tahap, halaman, utm_source, perangkat, created_at)
    VALUES (${d.ref}, ${d.vid}, ${d.tahap}, ${d.halaman}, ${d.utm}, ${d.perangkat}, ${new Date()})`; // UTC, sama dengan kolom DateTime Prisma lain
  return true;
}

/** Hapus data mentah funnel yang lebih lama dari 90 hari. */
export async function sapuFunnel() {
  const batas = new Date(Date.now() - SIMPAN_HARI * 86400_000);
  try {
    const n = await prisma.$executeRaw`DELETE FROM funnel_event WHERE created_at < ${batas}`;
    if (n > 0) console.log(`[funnel] ${n} data mentah > ${SIMPAN_HARI} hari dihapus`);
  } catch (e) {
    console.error("[funnel] gagal menyapu data lama", e);
  }
}

/** Jalankan penyapu tiap 6 jam (dipanggil sekali dari instrumentation.node.ts). */
export function mulaiSapuFunnel() {
  const g = globalThis as { __sapuFunnelTimer?: NodeJS.Timeout };
  if (g.__sapuFunnelTimer) return;
  g.__sapuFunnelTimer = setInterval(() => void sapuFunnel(), 6 * 3600_000);
  g.__sapuFunnelTimer.unref?.();
  setTimeout(() => void sapuFunnel(), 60_000).unref?.();
}
