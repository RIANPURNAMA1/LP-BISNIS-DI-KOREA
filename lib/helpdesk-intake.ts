import prisma from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { deskripsiKeHtml } from "@/lib/permintaan-html";
import { LABEL_JENIS, type StatusPermintaan } from "@/lib/permintaan-fitur";

/**
 * Integrasi ke Help Desk (helpdesk-next): permintaan dari halaman Dokumentasi Fitur otomatis
 * menjadi tiket, dan status tiket disinkronkan balik ke LP.
 *
 * .env (kosong = integrasi mati, permintaan tetap tersimpan lokal):
 *   HELPDESK_URL   alamat Help Desk, mis. http://localhost:3001
 *   HELPDESK_KEY   kunci API server situs (hds_...), dari Help Desk → Situs & Integrasi
 *
 * Kunci ini RAHASIA: hanya dipakai di server, jangan pakai prefix NEXT_PUBLIC_.
 */

const TIMEOUT_MS = 5000;

export const helpdeskAktif = () =>
  Boolean(process.env.HELPDESK_URL?.trim() && process.env.HELPDESK_KEY?.trim());

const apiBase = () => `${process.env.HELPDESK_URL!.trim().replace(/\/+$/, "")}/api/v1/intake/tickets`;
const headers = () => ({
  "Content-Type": "application/json",
  Authorization: `Bearer ${process.env.HELPDESK_KEY!.trim()}`,
});

/** Data tambahan saat status berubah: waktu selesai dicatat / dihapus. */
export function dataStatus(status: StatusPermintaan, selesaiAtLama: Date | null, waktu?: Date) {
  return {
    status,
    selesaiAt: status === "selesai" ? (selesaiAtLama ?? waktu ?? new Date()) : null,
  };
}

/** Id permintaan LP di Help Desk (kirim ulang dengan ref sama tidak membuat tiket ganda). */
const refPermintaan = (id: number) => `permintaan-${id}`;

// Jenis LP → kategori Help Desk
const KATEGORI: Record<string, string> = { bug: "perbaikan", perbaikan: "konten", fitur_baru: "fitur" };

// Status LP ↔ status Help Desk
const KE_HELPDESK: Record<StatusPermintaan, string> = {
  baru: "baru",
  diproses: "dikerjakan",
  selesai: "selesai",
  ditolak: "ditolak",
};
const DARI_HELPDESK: Record<string, StatusPermintaan> = {
  baru: "baru",
  ditangani: "diproses",
  dikerjakan: "diproses",
  menunggu: "diproses",
  selesai: "selesai",
  ditolak: "ditolak",
};

const ENTITAS: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', "#39": "'", nbsp: " " };

/** Deskripsi (JSON blok editor) → teks polos; tautan & lampiran ditulis sebagai URL lengkap. */
function deskripsiKeTeks(raw: string, basis: string): string {
  const html = deskripsiKeHtml(raw, basis);
  return html
    .replace(/<img[^>]*src="([^"]*)"[^>]*>/gi, "\n[Gambar] $1\n")
    .replace(/<a[^>]*href="([^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (_m, href: string, isi: string) => {
      const teks = isi.replace(/<[^>]+>/g, "").trim();
      return teks && teks !== href ? `${teks} (${href})` : href;
    })
    .replace(/<li[^>]*>/gi, "\n• ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|ul|ol|blockquote|pre|tr|table|figure)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&(amp|lt|gt|quot|#39|nbsp);/g, (_m, e: string) => ENTITAS[e])
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

type Baris = {
  id: number;
  jenis: string;
  prioritas: string;
  judul: string;
  deskripsi: string;
  menu: string;
  pengaju: string;
};

/** Kirim permintaan sebagai tiket baru; simpan kode & tautan tiketnya. Tidak pernah melempar error. */
export async function kirimKeHelpdesk(r: Baris): Promise<{ ok: boolean; kode?: string; error?: string }> {
  if (!helpdeskAktif()) return { ok: false, error: "Integrasi Help Desk belum dikonfigurasi." };
  try {
    const base = SITE_URL.replace(/\/+$/, "");
    const teks = deskripsiKeTeks(r.deskripsi, base) || "(tanpa deskripsi)";
    const res = await fetch(apiBase(), {
      method: "POST",
      headers: headers(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        judul: r.judul,
        deskripsi: `${teks}\n\n— ${LABEL_JENIS[r.jenis as keyof typeof LABEL_JENIS] ?? r.jenis} · permintaan #${r.id} dari panel admin LP`.slice(0, 15_000),
        kategori: KATEGORI[r.jenis] ?? "fitur",
        prioritas: r.prioritas,
        bagian: r.menu ? `Admin: ${r.menu}` : "Admin: Dokumentasi",
        nama: r.pengaju || "Admin LP",
        url: `${base}/admin/dokumentasi`,
        ref: refPermintaan(r.id),
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.kode) {
      return { ok: false, error: json?.error ?? `Help Desk menolak (HTTP ${res.status}).` };
    }
    await prisma.permintaanFitur.update({
      where: { id: r.id },
      data: { helpdeskKode: String(json.kode), helpdeskUrl: String(json.url ?? "") },
    });
    return { ok: true, kode: String(json.kode) };
  } catch (e) {
    console.error("[helpdesk] gagal mengirim tiket:", e);
    return { ok: false, error: "Help Desk tidak dapat dihubungi." };
  }
}

/** Samakan tiket di Help Desk dengan status baru dari LP. Mengembalikan pesan error bila gagal. */
export async function ubahStatusHelpdesk(kode: string, status: StatusPermintaan, oleh: string): Promise<string | null> {
  if (!helpdeskAktif()) return null;
  try {
    const res = await fetch(`${apiBase()}/${encodeURIComponent(kode)}`, {
      method: "PATCH",
      headers: headers(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ status: KE_HELPDESK[status], oleh }),
    });
    if (res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.error ?? `Help Desk menolak (HTTP ${res.status}).`;
  } catch {
    return "Help Desk tidak dapat dihubungi.";
  }
}

type StatusTiket = { kode: string; status: string; selesaiPada: string | null; url: string };

/**
 * Sinkronkan status permintaan yang punya tiket dari Help Desk. Gagal diam-diam
 * (halaman tetap tampil dengan data lokal).
 */
export async function sinkronStatusHelpdesk<
  T extends { id: number; helpdeskKode: string | null; status: string; selesaiAt: Date | null },
>(rows: T[]): Promise<T[]> {
  if (!helpdeskAktif()) return rows;
  const aktif = rows.filter((r) => r.helpdeskKode);
  if (aktif.length === 0) return rows;
  try {
    const kode = aktif.slice(0, 100).map((r) => r.helpdeskKode).join(",");
    const res = await fetch(`${apiBase()}?kode=${encodeURIComponent(kode)}`, {
      headers: headers(),
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) return rows;
    const json = (await res.json()) as { tickets?: StatusTiket[] };
    const peta = new Map((json.tickets ?? []).map((t) => [t.kode, t]));
    const hasil = [...rows];
    for (let i = 0; i < hasil.length; i++) {
      const r = hasil[i];
      const t = r.helpdeskKode ? peta.get(r.helpdeskKode) : undefined;
      const baru = t ? DARI_HELPDESK[t.status] : undefined;
      if (!baru || baru === r.status) continue;
      const data = dataStatus(baru, r.selesaiAt, t?.selesaiPada ? new Date(t.selesaiPada) : undefined);
      await prisma.permintaanFitur.update({ where: { id: r.id }, data });
      hasil[i] = { ...r, ...data };
    }
    return hasil;
  } catch {
    return rows;
  }
}

export type BalasanHelpdesk = { dari: "agen" | "pengaju"; oleh: string; teks: string; waktu: string };

/**
 * Balasan tim Help Desk untuk satu tiket (tanpa catatan internal). Pesan pertama pengaju
 * (= deskripsi permintaan) dilewati karena sudah tampil di LP.
 */
export async function ambilBalasanHelpdesk(
  kode: string,
): Promise<{ ok: true; balasan: BalasanHelpdesk[] } | { ok: false; error: string }> {
  if (!helpdeskAktif()) return { ok: false, error: "Integrasi Help Desk belum dikonfigurasi." };
  try {
    const res = await fetch(`${apiBase()}/${encodeURIComponent(kode)}`, {
      headers: headers(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    const json = await res.json().catch(() => null);
    if (!res.ok) return { ok: false, error: json?.error ?? `Help Desk menolak (HTTP ${res.status}).` };
    const semua = (json?.percakapan ?? []) as BalasanHelpdesk[];
    const pertama = semua.findIndex((m) => m.dari === "pengaju");
    return { ok: true, balasan: semua.filter((_m, i) => i !== pertama) };
  } catch {
    return { ok: false, error: "Help Desk tidak dapat dihubungi." };
  }
}
