import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { notifyPermintaanFitur } from "@/lib/wa-notif";
import { kirimKeHelpdesk, sinkronStatusHelpdesk } from "@/lib/helpdesk-intake";
import {
  JENIS_PERMINTAAN,
  LABEL_JENIS,
  LABEL_PRIORITAS,
  MAKS_JUDUL,
  MAKS_UKURAN_DESKRIPSI,
  PRIORITAS_PERMINTAAN,
  type JenisPermintaan,
  ringkasDeskripsi,
  type PrioritasPermintaan,
} from "@/lib/permintaan-fitur";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

// ─── GET — daftar permintaan (terbaru dulu) ───
export async function GET() {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const rows = await prisma.permintaanFitur.findMany({ orderBy: { id: "desc" } });
    // Status mengikuti tiket di Help Desk (gagal diam-diam bila tidak terhubung).
    const data = await sinkronStatusHelpdesk(rows);
    return NextResponse.json({ success: true, data });
  } catch (e) {
    console.error("GET /api/admin/permintaan-fitur error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}

// ─── POST — ajukan permintaan { jenis, prioritas, judul, deskripsi, menu?, fitur? } ───
export async function POST(req: NextRequest) {
  try {
    const session = await requireAdmin();
    if (!session) return fail("Tidak terautentikasi.", 401);
    const body = await req.json().catch(() => null);

    const jenis = String(body?.jenis ?? "") as JenisPermintaan;
    const prioritas = String(body?.prioritas ?? "sedang") as PrioritasPermintaan;
    if (!JENIS_PERMINTAAN.includes(jenis)) return fail("Jenis permintaan tidak valid.");
    if (!PRIORITAS_PERMINTAAN.includes(prioritas)) return fail("Prioritas tidak valid.");

    const judul = String(body?.judul ?? "").trim();
    const deskripsi = String(body?.deskripsi ?? "").trim();
    if (!judul) return fail("Judul wajib diisi.");
    if (judul.length > MAKS_JUDUL) return fail(`Judul maksimal ${MAKS_JUDUL} karakter.`);
    if (deskripsi.length > MAKS_UKURAN_DESKRIPSI) return fail("Deskripsi terlalu besar.");
    const ringkas = ringkasDeskripsi(deskripsi);
    if (!ringkas.teks && ringkas.lampiran === 0) return fail("Deskripsi wajib diisi.");

    const menu = String(body?.menu ?? "").trim().slice(0, 60);
    const fitur = String(body?.fitur ?? "").trim().slice(0, 80);
    const pengaju = String(session.user?.name ?? session.user?.email ?? "").slice(0, 255);

    const row = await prisma.permintaanFitur.create({
      data: { jenis, prioritas, judul, deskripsi, menu, fitur, pengaju },
    });

    void notifyPermintaanFitur({
      id: row.id,
      jenis: LABEL_JENIS[jenis],
      prioritas: LABEL_PRIORITAS[prioritas],
      judul,
      menu,
      pengaju,
    });

    // Teruskan ke Help Desk; bila gagal, permintaan tetap tersimpan dan bisa dikirim ulang.
    const helpdesk = await kirimKeHelpdesk({ id: row.id, jenis, prioritas, judul, deskripsi, menu, pengaju });
    const data = await prisma.permintaanFitur.findUnique({ where: { id: row.id } });
    return NextResponse.json({ success: true, data, helpdesk });
  } catch (e) {
    console.error("POST /api/admin/permintaan-fitur error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
