import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { kirimKeHelpdesk } from "@/lib/helpdesk-intake";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

// ─── POST — kirim (ulang) permintaan ke Help Desk bila belum punya tiket ───
export async function POST(_req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) return fail("ID tidak valid.");

    const row = await prisma.permintaanFitur.findUnique({ where: { id } });
    if (!row) return fail("Permintaan tidak ditemukan.", 404);
    if (row.helpdeskKode) return fail("Permintaan ini sudah punya tiket di Help Desk.");

    // ref permintaan-<id>: kirim ulang tidak pernah membuat tiket ganda di Help Desk.
    const kirim = await kirimKeHelpdesk(row);
    if (!kirim.ok) return fail(kirim.error ?? "Gagal mengirim ke Help Desk.", 502);

    const data = await prisma.permintaanFitur.findUnique({ where: { id } });
    return NextResponse.json({ success: true, data });
  } catch (e) {
    console.error("POST /api/admin/permintaan-fitur/[id]/kirim error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
