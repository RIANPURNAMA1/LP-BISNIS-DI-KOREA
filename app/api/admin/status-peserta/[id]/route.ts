import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { warnaValid, kunciKustom } from "@/lib/status-peserta";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

/** Ubah kategori status kustom. Status bawaan tidak ada di tabel ini, jadi tidak bisa diubah. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    const body = await req.json().catch(() => null);
    const label = String(body?.label ?? "").trim().replace(/\s+/g, " ");
    const warna = String(body?.warna ?? "slate").trim().toLowerCase();
    if (label.length < 2 || label.length > 50) return fail("Nama status 2–50 karakter.");
    if (!warnaValid(warna)) return fail("Warna tidak valid (pilih preset atau kode #rrggbb).");
    const ada = await prisma.statusPesertaKustom.findFirst({ where: { label, id: { not: id } }, select: { id: true } });
    if (ada) return fail("Nama status sudah ada.");
    const r = await prisma.statusPesertaKustom.updateMany({ where: { id }, data: { label, warna } });
    if (!r.count) return fail("Status tidak ditemukan.", 404);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("PATCH /api/admin/status-peserta/[id] error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}

/** Hapus kategori kustom; peserta yang memakainya kembali ke status otomatis. */
export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    const [dipakai, r] = await prisma.$transaction([
      prisma.pendaftaran.updateMany({ where: { statusManual: kunciKustom(id) }, data: { statusManual: null, statusManualAt: null } }),
      prisma.statusPesertaKustom.deleteMany({ where: { id } }),
    ]);
    if (!r.count) return fail("Status tidak ditemukan.", 404);
    return NextResponse.json({ success: true, dikembalikan: dipakai.count });
  } catch (e) {
    console.error("DELETE /api/admin/status-peserta/[id] error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
