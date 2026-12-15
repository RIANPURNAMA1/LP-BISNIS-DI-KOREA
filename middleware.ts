import NextAuth from "next-auth";
import { NextResponse, type NextFetchEvent, type NextRequest } from "next/server";
import { KATSM_COOKIE_MAX_AGE, KATSM_REF_COOKIE, KATSM_VID_COOKIE, bersihkanRef, bersihkanVid } from "@/lib/katsm-ref";
import authConfig from "@/lib/auth.config";
import type { Role } from "@/lib/auth.config";

const { auth } = NextAuth(authConfig);

const HOME: Record<Role, string> = {
  admin: "/admin",
  peserta: "/peserta",
};

const authMiddleware = auth((req) => {
  const { nextUrl } = req;
  const path = nextUrl.pathname;
  const rawRole = (req.auth?.user as { role?: string } | undefined)?.role;
  // Sesi lama dengan role yang sudah tidak ada (mis. affiliate) dianggap belum login.
  const role = rawRole === "admin" || rawRole === "peserta" ? (rawRole as Role) : undefined;

  // Fitur affiliate sudah dihapus: tautan lama /afiliasi... diarahkan ke beranda.
  if (path === "/afiliasi" || path.startsWith("/afiliasi/")) {
    return Response.redirect(new URL("/", nextUrl.origin));
  }

  const isAdminArea = path.startsWith("/admin");
  const isAdminLogin = path === "/admin/login";
  const isPesertaArea = path.startsWith("/peserta");
  const isPembayaranArea = path.startsWith("/pembayaran");
  const isLogin = path === "/login";

  const go = (to: string, withCallback = false) => {
    const url = new URL(to, nextUrl.origin);
    if (withCallback) url.searchParams.set("callbackUrl", `${path}${nextUrl.search}`);
    return Response.redirect(url);
  };

  // Belum login
  if (!role) {
    if (isAdminArea && !isAdminLogin) return go("/login", true);
    if (isPesertaArea || isPembayaranArea) return go("/login", true);
    return undefined;
  }

  // Sudah login: halaman login mengarah ke beranda sesuai role
  if (isAdminLogin || isLogin) return go(HOME[role]);

  // Role tidak boleh masuk area role lain
  if (isAdminArea && role !== "admin") return go(HOME[role]);
  if (isPesertaArea && role !== "peserta") return go(HOME[role]);
  // Halaman pembayaran hanya untuk peserta (admin kembali ke dashboard-nya).
  if (isPembayaranArea && role !== "peserta") return go(HOME[role]);

  // Catatan: pengecekan status akses (sudah bayar/belum) sengaja tidak di sini.
  // Middleware jalan di edge tanpa DB; otoritas ada di requirePesertaAktif()
  // dan server layout /peserta yang mengecek aksesAktifAt langsung dari DB.

  return undefined;
});

const AREA_AUTH = /^\/(admin|peserta|pembayaran|afiliasi|login)(\/|$)/;

/**
 * Link affiliate KAT SM mendarat di beranda (?ref=KODE&vid=...). Simpan ke cookie agar kode
 * tetap terbawa sampai form /daftar, walau calon peserta pindah-pindah halaman dulu.
 * Link terakhir yang diklik yang dipakai (sama dengan aturan komisi di KAT SM).
 */
export default async function middleware(req: NextRequest, ev: NextFetchEvent) {
  const ref = bersihkanRef(req.nextUrl.searchParams.get("ref"));
  if (AREA_AUTH.test(req.nextUrl.pathname)) {
    return (authMiddleware as unknown as (r: NextRequest, e: NextFetchEvent) => Promise<Response | undefined>)(req, ev);
  }
  const res = NextResponse.next();
  if (ref) {
    const opsi = { maxAge: KATSM_COOKIE_MAX_AGE, path: "/", sameSite: "lax" as const, secure: process.env.NODE_ENV === "production" };
    res.cookies.set(KATSM_REF_COOKIE, ref, opsi);
    const vid = bersihkanVid(req.nextUrl.searchParams.get("vid"));
    // vid lama milik link lain tidak boleh ikut terpakai untuk ref baru.
    if (vid) res.cookies.set(KATSM_VID_COOKIE, vid, opsi);
    else res.cookies.delete(KATSM_VID_COOKIE);
  }
  return res;
}

export const config = {
  // Semua halaman (bukan API, aset Next, atau file statis): area login dijaga authMiddleware,
  // halaman publik hanya menyimpan kode referral KAT SM.
  matcher: ["/((?!api|_next/static|_next/image|favicon.ico|.*\\.[a-zA-Z0-9]+$).*)"],
};
