import prisma from "@/lib/db";
import { SITE_URL } from "@/lib/site";
import { deskripsiKeHtml } from "@/lib/permintaan-html";
import type { StatusPermintaan } from "@/lib/permintaan-fitur";

/**
 * Integrasi ke Task Manager (Mendunia Workbase): permintaan perbaikan dari halaman
 * Dokumentasi Fitur otomatis menjadi kartu di board, dan statusnya disinkronkan balik.
 *
 * .env (kosong = integrasi mati, permintaan tetap tersimpan lokal):
 *   TASK_MANAGE_URL      basis API, mis. http://localhost:4000  (tanpa /api/v1)
 *   TASK_MANAGE_KEY      sama dengan INTAKE_SECRET di Task Manager
 *   TASK_MANAGE_WEB_URL  basis web untuk tautan kartu, mis. http://localhost:5173
 *
 * Project/divisi tujuan kartu diatur di Task Manager (Pengaturan project -> Terima permintaan klien),
 * bukan di sini.
 */

const TIMEOUT_MS = 5000;

export const taskManageAktif = () =>
  Boolean(process.env.TASK_MANAGE_URL?.trim() && process.env.TASK_MANAGE_KEY?.trim());

const apiBase = () => `${process.env.TASK_MANAGE_URL!.trim().replace(/\/+$/, "")}/api/v1`;
const headers = () => ({
  "Content-Type": "application/json",
  "x-intake-key": process.env.TASK_MANAGE_KEY!.trim(),
});

type Baris = {
  id: number;
  jenis: string;
  prioritas: string;
  judul: string;
  deskripsi: string;
  menu: string;
  pengaju: string;
};

/** Kirim permintaan sebagai kartu baru; simpan id & tautan kartunya. Tidak pernah melempar error. */
export async function kirimKeTaskManage(r: Baris): Promise<{ ok: boolean; error?: string }> {
  if (!taskManageAktif()) return { ok: false, error: "Integrasi Task Manager belum dikonfigurasi." };
  try {
    const base = SITE_URL.replace(/\/+$/, "");
    const res = await fetch(`${apiBase()}/intake/cards`, {
      method: "POST",
      headers: headers(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({
        title: r.menu ? `${r.judul} (${r.menu})` : r.judul,
        descriptionHtml: deskripsiKeHtml(r.deskripsi, base),
        type: r.jenis,
        priority: r.prioritas,
        sourceUrl: `${base}/admin/dokumentasi`,
        requester: r.pengaju || undefined,
      }),
    });
    const json = await res.json().catch(() => null);
    if (!res.ok || !json?.cardId) {
      return { ok: false, error: json?.error?.message ?? `Task Manager menolak (HTTP ${res.status}).` };
    }
    const web = (process.env.TASK_MANAGE_WEB_URL?.trim() || "").replace(/\/+$/, "");
    await prisma.permintaanFitur.update({
      where: { id: r.id },
      data: { cardId: String(json.cardId), cardUrl: web ? `${web}/projects/${json.projectId}` : "" },
    });
    return { ok: true };
  } catch (e) {
    console.error("[task-manage] gagal mengirim kartu:", e);
    return { ok: false, error: "Task Manager tidak dapat dihubungi." };
  }
}

type StatusKartu = {
  id: string;
  list: string;
  first: boolean;
  completed: boolean;
  archived: boolean;
  completedAt: string | null;
};

/**
 * Status kartu → status permintaan (mengikuti kolom & tanda selesai di Task Manager):
 * selesai/kolom Done → Selesai, diarsipkan → Ditolak, kolom proses → Diproses,
 * kolom pertama → Baru. Kolom lain yang tak dikenal tidak mengubah status.
 */
function petakan(k: StatusKartu, sekarang: StatusPermintaan): StatusPermintaan {
  if (k.completed) return "selesai";
  if (k.archived) return "ditolak";
  if (/selesai|done|rilis|release/i.test(k.list)) return "selesai";
  if (/proses|doing|progress|review|kerja|develop|test/i.test(k.list)) return "diproses";
  if (k.first) return "baru";
  return sekarang === "selesai" || sekarang === "ditolak" ? "diproses" : sekarang;
}

/** Data tambahan saat status berubah: waktu selesai dicatat / dihapus. */
export function dataStatus(status: StatusPermintaan, selesaiAtLama: Date | null, waktu?: Date) {
  return {
    status,
    selesaiAt: status === "selesai" ? (selesaiAtLama ?? waktu ?? new Date()) : null,
  };
}

/** Samakan kartu di Task Manager dengan status baru dari LP. Mengembalikan pesan error bila gagal. */
export async function ubahStatusKartu(cardId: string, status: StatusPermintaan): Promise<string | null> {
  if (!taskManageAktif()) return null;
  try {
    const res = await fetch(`${apiBase()}/intake/cards/${encodeURIComponent(cardId)}`, {
      method: "PATCH",
      headers: headers(),
      signal: AbortSignal.timeout(TIMEOUT_MS),
      body: JSON.stringify({ status }),
    });
    if (res.ok) return null;
    const json = await res.json().catch(() => null);
    return json?.error?.message ?? `Task Manager menolak (HTTP ${res.status}).`;
  } catch {
    return "Task Manager tidak dapat dihubungi.";
  }
}

/**
 * Sinkronkan status permintaan yang punya kartu dari Task Manager. Gagal diam-diam
 * (halaman tetap tampil dengan data lokal).
 */
export async function sinkronStatus<
  T extends { id: number; cardId: string | null; status: string; selesaiAt: Date | null },
>(
  rows: T[],
): Promise<T[]> {
  if (!taskManageAktif()) return rows;
  const aktif = rows.filter((r) => r.cardId);
  if (aktif.length === 0) return rows;
  try {
    const ids = aktif.slice(0, 100).map((r) => r.cardId).join(",");
    const res = await fetch(`${apiBase()}/intake/cards?ids=${encodeURIComponent(ids)}`, {
      headers: headers(),
      signal: AbortSignal.timeout(3000),
      cache: "no-store",
    });
    if (!res.ok) return rows;
    const json = (await res.json()) as { cards?: StatusKartu[] };
    const peta = new Map((json.cards ?? []).map((k) => [k.id, k]));
    const hasil = [...rows];
    for (let i = 0; i < hasil.length; i++) {
      const r = hasil[i];
      const k = r.cardId ? peta.get(r.cardId) : undefined;
      if (!k) continue;
      const baru = petakan(k, r.status as StatusPermintaan);
      if (baru !== r.status) {
        const data = dataStatus(baru, r.selesaiAt, k.completedAt ? new Date(k.completedAt) : undefined);
        await prisma.permintaanFitur.update({ where: { id: r.id }, data });
        hasil[i] = { ...r, ...data };
      }
    }
    return hasil;
  } catch {
    return rows;
  }
}
