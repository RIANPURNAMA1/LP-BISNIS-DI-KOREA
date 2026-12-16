import { NextRequest, NextResponse } from "next/server";
import { KATSM_REF_COOKIE, bersihkanRef, bersihkanVid } from "@/lib/katsm-ref";
import { catatFunnel, isBot, isTahapFunnel, perangkatDariUa, terlaluBanyak } from "@/lib/funnel";

export const dynamic = "force-dynamic";

/**
 * POST { tahap, vid, utm?, halaman? } dari FunnelTracker di browser.
 * Kode member diambil dari cookie referral (bukan dari body), jadi hanya pengunjung yang datang
 * lewat link member KAT SM yang tercatat. Selalu membalas 204 agar tidak mengganggu halaman.
 */
export async function POST(req: NextRequest) {
  const kosong = new NextResponse(null, { status: 204, headers: { "Cache-Control": "no-store" } });
  try {
    const ref = bersihkanRef(req.cookies.get(KATSM_REF_COOKIE)?.value);
    if (!ref) return kosong;
    const ua = req.headers.get("user-agent");
    if (isBot(ua)) return kosong;
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || req.headers.get("x-real-ip") || "lokal";
    if (terlaluBanyak(ip)) return kosong;

    const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
    if (!body || !isTahapFunnel(body.tahap)) return kosong;
    const vid = bersihkanVid(typeof body.vid === "string" ? body.vid : null);
    if (!vid) return kosong;
    const utm = typeof body.utm === "string" ? body.utm.trim().toLowerCase().slice(0, 100) || null : null;
    const halaman = typeof body.halaman === "string" && body.halaman.startsWith("/") ? body.halaman.slice(0, 200) : null;

    await catatFunnel({ ref, vid, tahap: body.tahap, halaman, utm, perangkat: perangkatDariUa(ua) });
  } catch (e) {
    console.error("[funnel] gagal mencatat", e);
  }
  return kosong;
}
