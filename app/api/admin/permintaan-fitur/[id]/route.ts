import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { MAKS_CATATAN, STATUS_PERMINTAAN, type StatusPermintaan } from "@/lib/permintaan-fitur";
import { dataStatus, ubahStatusHelpdesk } from "@/lib/helpdesk-intake";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

const parseId = (v: string) => {
  const n = Number(v);
  return Number.isInteger(n) && n > 0 ? n : null;
};

// ─── PATCH — ubah status dan/atau catatan developer ───
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin();
    if (!session) return fail("Tidak terautentikasi.", 401);
    const id = parseId(params.id);
    if (!id) return fail("ID tidak valid.");
    const body = await req.json().catch(() => null);

    const data: { status?: StatusPermintaan; selesaiAt?: Date | null; catatanDeveloper?: string } = {};
    let statusBaru: StatusPermintaan | null = null;
    if (body?.status !== undefined) {
      const status = String(body.status) as StatusPermintaan;
      if (!STATUS_PERMINTAAN.includes(status)) return fail("Status tidak valid.");
      statusBaru = status;
    }
    if (body?.catatanDeveloper !== undefined) {
      const catatan = String(body.catatanDeveloper).trim();
      if (catatan.length > MAKS_CATATAN) return fail(`Catatan maksimal ${MAKS_CATATAN} karakter.`);
      data.catatanDeveloper = catatan;
    }
    if (!statusBaru && Object.keys(data).length === 0) return fail("Tidak ada perubahan.");

    const lama = await prisma.permintaanFitur.findUnique({ where: { id } });
    if (!lama) return fail("Permintaan tidak ditemukan.", 404);

    if (statusBaru && statusBaru !== lama.status) {
      // Tiket di Help Desk disamakan dulu; bila gagal status tidak diubah agar tidak saling menimpa.
      if (lama.helpdeskKode) {
        const oleh = String(session.user?.name ?? session.user?.email ?? "Admin LP").slice(0, 80);
        const galat = await ubahStatusHelpdesk(lama.helpdeskKode, statusBaru, oleh);
        if (galat) return fail(`${galat} Status belum diubah.`, 502);
      }
      Object.assign(data, dataStatus(statusBaru, lama.selesaiAt));
    }

    const row = await prisma.permintaanFitur.update({ where: { id }, data });
    return NextResponse.json({ success: true, data: row });
  } catch (e) {
    console.error("PATCH /api/admin/permintaan-fitur/[id] error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}

// ─── DELETE — hapus permintaan ───
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseId(params.id);
    if (!id) return fail("ID tidak valid.");
    const row = await prisma.permintaanFitur.delete({ where: { id } }).catch(() => null);
    if (!row) return fail("Permintaan tidak ditemukan.", 404);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("DELETE /api/admin/permintaan-fitur/[id] error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
