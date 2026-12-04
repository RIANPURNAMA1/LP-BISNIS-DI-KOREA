import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { kirimKeTaskManage } from "@/lib/task-manage";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

// ─── POST — kirim (ulang) permintaan ke Task Manager bila belum punya kartu ───
export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const id = Number(params.id);
    if (!Number.isInteger(id) || id <= 0) return fail("ID tidak valid.");

    const row = await prisma.permintaanFitur.findUnique({ where: { id } });
    if (!row) return fail("Permintaan tidak ditemukan.", 404);
    // `ulang`: buat kartu baru di tujuan terkini (kartu lama tetap ada di Task Manager).
    const body = await req.json().catch(() => null);
    if (row.cardId && body?.ulang !== true)
      return fail("Permintaan ini sudah punya kartu di Task Manager.");

    const kirim = await kirimKeTaskManage(row);
    if (!kirim.ok) return fail(kirim.error ?? "Gagal mengirim ke Task Manager.", 502);

    const data = await prisma.permintaanFitur.findUnique({ where: { id } });
    return NextResponse.json({ success: true, data });
  } catch (e) {
    console.error("POST /api/admin/permintaan-fitur/[id]/kirim error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
