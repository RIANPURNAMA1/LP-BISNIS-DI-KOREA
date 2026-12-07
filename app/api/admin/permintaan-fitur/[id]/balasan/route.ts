import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { ambilBalasanHelpdesk } from "@/lib/helpdesk-intake";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

// ─── GET — balasan tim Help Desk untuk permintaan ini ───
export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) return fail("ID tidak valid.");

    const row = await prisma.permintaanFitur.findUnique({ where: { id }, select: { helpdeskKode: true } });
    if (!row) return fail("Permintaan tidak ditemukan.", 404);
    if (!row.helpdeskKode) return NextResponse.json({ success: true, data: [] });

    const hasil = await ambilBalasanHelpdesk(row.helpdeskKode);
    if (!hasil.ok) return fail(hasil.error, 502);
    return NextResponse.json({ success: true, data: hasil.balasan });
  } catch (e) {
    console.error("GET /api/admin/permintaan-fitur/[id]/balasan error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
