import { NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { requireAdmin } from "@/lib/guard";
import { WARNA_OPTIONS } from "@/lib/event";
import { getStatusJoin } from "@/lib/statusJoin";

export const dynamic = "force-dynamic";

const fail = (error: string, status = 400) =>
  NextResponse.json({ success: false, error }, { status });

function slug(label: string) {
  return label
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 24);
}

// ─── GET — daftar lengkap (dengan id) untuk halaman kelola ───
export async function GET() {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    await getStatusJoin(); // isi data bawaan bila masih kosong
    const data = await prisma.statusJoin.findMany({ orderBy: [{ urutan: "asc" }, { id: "asc" }] });
    return NextResponse.json({ success: true, data });
  } catch (e) {
    console.error("GET /api/admin/status-join error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}

// ─── POST — tambah status { label, warna } ───
export async function POST(req: NextRequest) {
  try {
    if (!(await requireAdmin())) return fail("Tidak terautentikasi.", 401);
    const body = await req.json().catch(() => null);
    const label = String(body?.label ?? "").trim().slice(0, 60);
    const warna = String(body?.warna ?? "slate");
    if (!label) return fail("Nama status wajib diisi.");
    if (!(WARNA_OPTIONS as readonly string[]).includes(warna)) return fail("Warna tidak valid.");

    await getStatusJoin(); // pastikan data bawaan sudah ada
    const dasar = slug(label) || "status";
    let value = dasar;
    for (let i = 2; await prisma.statusJoin.findUnique({ where: { value } }); i++) {
      value = `${dasar}-${i}`;
    }
    const last = await prisma.statusJoin.aggregate({ _max: { urutan: true } });
    const data = await prisma.statusJoin.create({
      data: { value, label, warna, urutan: (last._max.urutan ?? 0) + 1 },
    });
    return NextResponse.json({ success: true, data }, { status: 201 });
  } catch (e) {
    console.error("POST /api/admin/status-join error:", e);
    return fail("Terjadi kesalahan server.", 500);
  }
}
