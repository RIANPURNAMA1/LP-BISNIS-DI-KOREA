import { NextResponse } from "next/server";
import { requireAdmin } from "@/lib/guard";
import { getAntrianAi } from "@/lib/ai-screening";

export const dynamic = "force-dynamic";

/** Antrian screening AI: siapa yang sedang diperiksa, yang menunggu giliran, dan hasil terakhir. */
export async function GET() {
  if (!(await requireAdmin())?.user) {
    return NextResponse.json({ success: false, error: "Tidak terautentikasi." }, { status: 401 });
  }
  return NextResponse.json({ success: true, ...getAntrianAi() });
}
