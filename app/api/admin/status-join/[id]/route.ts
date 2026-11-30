import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { WARNA_OPTIONS } from "@/lib/event";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

type Ctx = { params: { id: string } };

// ─── PATCH — ubah { label?, warna?, arah?: "naik" | "turun" } ───
export async function PATCH(req: NextRequest, { params }: Ctx) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    if (!Number.isFinite(id)) return fail("ID tidak valid.");
    const body = await req.json().catch(() => null);

    const item = await prisma.statusJoin.findUnique({ where: { id } });
    if (!item) return fail("Status tidak ditemukan.", 404);

    if (body?.arah === "naik" || body?.arah === "turun") {
      const semua = await prisma.statusJoin.findMany({ orderBy: [{ urutan: "asc" }, { id: "asc" }] });
      const i = semua.findIndex((s) => s.id === id);
      const j = body.arah === "naik" ? i - 1 : i + 1;
      if (j < 0 || j >= semua.length) return NextResponse.json({ success: true });
      const urut = semua.map((s) => s.id);
      [urut[i], urut[j]] = [urut[j], urut[i]];
      await prisma.$transaction(
        urut.map((sid, idx) => prisma.statusJoin.update({ where: { id: sid }, data: { urutan: idx + 1 } }))
      );
      return NextResponse.json({ success: true });
    }

    const data: { label?: string; warna?: string } = {};
    if (body?.label !== undefined) {
      const label = String(body.label).trim().slice(0, 60);
      if (!label) return fail("Nama status wajib diisi.");
      data.label = label;
    }
    if (body?.warna !== undefined) {
      if (!(WARNA_OPTIONS as readonly string[]).includes(String(body.warna))) return fail("Warna tidak valid.");
      data.warna = String(body.warna);
    }
    const updated = await prisma.statusJoin.update({ where: { id }, data });
    return NextResponse.json({ success: true, data: updated });
  } catch (e) {
    console.error("PATCH /api/admin/status-join error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}

// ─── DELETE — hapus status (ditolak untuk status sistem / yang masih dipakai) ───
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    if (!Number.isFinite(id)) return fail("ID tidak valid.");

    const item = await prisma.statusJoin.findUnique({ where: { id } });
    if (!item) return fail("Status tidak ditemukan.", 404);
    if (item.sistem) return fail("Status bawaan sistem tidak bisa dihapus.", 409);

    const dipakai = await prisma.pendaftaran.count({ where: { eventStatus: item.value } });
    if (dipakai > 0)
      return fail(`Masih dipakai ${dipakai} pendaftar. Pindahkan dulu statusnya sebelum menghapus.`, 409);

    await prisma.statusJoin.delete({ where: { id } });
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("DELETE /api/admin/status-join error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
