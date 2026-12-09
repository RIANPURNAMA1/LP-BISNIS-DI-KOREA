import { NextRequest, NextResponse } from "next/server";

// Cari nama affiliate KAT SM dari kode (?ref=) untuk ditampilkan di formulir pendaftaran.
// Dipanggil dari server ke server, sehingga tidak butuh CORS.
export async function GET(req: NextRequest) {
  const ref = (req.nextUrl.searchParams.get("ref") ?? "").trim().toUpperCase();
  if (!/^[A-Z0-9]{1,20}$/.test(ref)) return NextResponse.json({ found: false });
  const base = process.env.KATSM_URL || "http://localhost:3100";
  try {
    const res = await fetch(`${base}/api/v1/affiliates/${ref}`, { cache: "no-store", signal: AbortSignal.timeout(4000) });
    if (!res.ok) return NextResponse.json({ found: false });
    const j = (await res.json()) as { name?: string; code?: string };
    return j.name ? NextResponse.json({ found: true, name: j.name, code: j.code ?? ref }) : NextResponse.json({ found: false });
  } catch {
    return NextResponse.json({ found: false });
  }
}
