import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { isFollowUpStatus } from "@/lib/follow-up";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

const parseId = (raw: string) => {
  const id = parseInt(raw, 10);
  return Number.isInteger(id) && id > 0 ? id : null;
};

/** Riwayat follow up satu peserta (terbaru dulu). */
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseId(params.id);
    if (!id) return fail("ID tidak valid.");
    const data = await prisma.followUpLog.findMany({
      where: { pendaftaranId: id },
      orderBy: { createdAt: "desc" },
      take: 100,
      select: { id: true, status: true, catatan: true, oleh: true, createdAt: true },
    });
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("GET /api/admin/follow-up/[id] error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}

/**
 * Ubah status follow up + catatan. Setiap perubahan dicatat di riwayat.
 * PUT { status: FollowUpStatus, catatan?: string }
 */
export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const session = await requireAdmin();
    if (!session) return fail("Tidak terautentikasi.", 401);
    const id = parseId(params.id);
    const body = await req.json().catch(() => null);
    const status = body?.status;
    if (!id || !isFollowUpStatus(status)) return fail("Status follow up tidak valid.");
    const catatan = typeof body?.catatan === "string" ? body.catatan.trim() : "";
    if (catatan.length > 500) return fail("Catatan maksimal 500 karakter.");

    const peserta = await prisma.pendaftaran.findUnique({ where: { id }, select: { aksesAktifAt: true } });
    if (!peserta) return fail("Peserta tidak ditemukan.", 404);
    if (!peserta.aksesAktifAt) return fail("Follow up hanya untuk peserta yang sudah bayar.", 409);

    const sekarang = new Date();
    const oleh = (session.user?.name || session.user?.email || "Admin").slice(0, 100);
    const [data] = await prisma.$transaction([
      prisma.pendaftaran.update({
        where: { id },
        data: { followUpStatus: status, followUpCatatan: catatan || null, followUpAt: sekarang },
        select: { id: true, followUpStatus: true, followUpCatatan: true, followUpAt: true },
      }),
      prisma.followUpLog.create({
        data: { pendaftaranId: id, status, catatan: catatan || null, oleh },
      }),
    ]);
    return NextResponse.json({ success: true, data });
  } catch (error) {
    console.error("PUT /api/admin/follow-up/[id] error:", error);
    return fail("Terjadi kesalahan server.", 500);
  }
}
