import { NextResponse } from "next/server";
import { getStatusJoin } from "@/lib/statusJoin";

export const dynamic = "force-dynamic";

// Daftar opsi status (hanya label & warna, tidak sensitif) — dipakai admin & dashboard afiliasi.
export async function GET() {
  try {
    return NextResponse.json({ success: true, data: await getStatusJoin() });
  } catch (e) {
    console.error("GET /api/status-join error:", e);
    return NextResponse.json({ success: false, error: "Terjadi kesalahan server." }, { status: 500 });
  }
}
