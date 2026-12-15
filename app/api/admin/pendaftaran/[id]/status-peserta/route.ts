import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { statusManualValid } from "@/lib/status-peserta";
import { ambilStatusKustom } from "@/lib/status-peserta-db";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

/** Set status peserta manual. Body: { status: "" } = kembali otomatis; key bawaan; atau "k<id>" kustom. */
export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = parseInt(params.id, 10);
    if (!Number.isFinite(id)) return fail("ID tidak valid.");
    const body = await req.json().catch(() => null);
    const status = String(body?.status ?? "");
    if (!statusManualValid(status, await ambilStatusKustom())) return fail("Status tidak valid.");
    const r = await prisma.pendaftaran.updateMany({
      where: { id },
      data: status ? { statusManual: status, statusManualAt: new Date() } : { statusManual: null, statusManualAt: null },
    });
    if (!r.count) return fail("Data tidak ditemukan.", 404);
    return NextResponse.json({ success: true });
  } catch (e) {
    console.error("PATCH /api/admin/pendaftaran/[id]/status-peserta error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
