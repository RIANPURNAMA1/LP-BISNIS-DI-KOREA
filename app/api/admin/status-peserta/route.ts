import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { warnaValid } from "@/lib/status-peserta";
import { ambilStatusKustom } from "@/lib/status-peserta-db";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) => NextResponse.json({ success: false, error }, { status });

/** Daftar kategori status peserta kustom (status bawaan ada di lib/status-peserta & terkunci). */
export async function GET() {
  if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
  return NextResponse.json({ success: true, data: await ambilStatusKustom() });
}

/** Tambah kategori status. Body: { label, warna } */
export async function POST(req: NextRequest) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const body = await req.json().catch(() => null);
    const label = String(body?.label ?? "").trim().replace(/\s+/g, " ");
    const warna = String(body?.warna ?? "slate").trim().toLowerCase();
    if (label.length < 2 || label.length > 50) return fail("Nama status 2–50 karakter.");
    if (!warnaValid(warna)) return fail("Warna tidak valid (pilih preset atau kode #rrggbb).");
    const kustom = await ambilStatusKustom();
    if (kustom.length >= 50) return fail("Maksimal 50 status tambahan.");
    if (kustom.some((k) => k.label.toLowerCase() === label.toLowerCase())) return fail("Nama status sudah ada.");
    const urutan = Math.max(0, ...kustom.map((k) => k.urutan ?? 0)) + 1;
    const data = await prisma.statusPesertaKustom.create({ data: { label, warna, urutan }, select: { id: true, label: true, warna: true, urutan: true } });
    return NextResponse.json({ success: true, data });
  } catch (e) {
    console.error("POST /api/admin/status-peserta error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
