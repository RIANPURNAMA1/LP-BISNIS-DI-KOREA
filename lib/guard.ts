import { headers } from "next/headers";
import { timingSafeEqual } from "node:crypto";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import type { Role } from "@/lib/auth.config";

type SessionUser = { id?: string; role?: Role };

/** Sesi dengan role tertentu, atau null jika belum login / role tidak sesuai. */
async function requireRole(role: Role) {
  const session = await auth();
  const user = session?.user as SessionUser | undefined;
  return user && user.role === role ? session : null;
}

/**
 * Panggilan server-ke-server dari KAT SM: header `x-katsm-token` harus sama
 * dengan env KATSM_API_TOKEN (dibandingkan timing-safe). Token kosong = dinonaktifkan.
 */
async function hasServiceToken() {
  const expected = process.env.KATSM_API_TOKEN;
  if (!expected || expected.length < 16) return false;
  const got = (await headers()).get("x-katsm-token") ?? "";
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export async function requireAdmin() {
  const session = await requireRole("admin");
  if (session) return session;
  if (await hasServiceToken()) {
    return { user: { id: "katsm", name: "KAT SM", role: "admin" as Role }, expires: "" } as NonNullable<typeof session>;
  }
  return null;
}

/** Sesi peserta beserta id pendaftaran-nya (belum termasuk status akses). */
export async function requirePeserta() {
  const session = await requireRole("peserta");
  const id = parseInt((session?.user as SessionUser | undefined)?.id ?? "", 10);
  return session && Number.isFinite(id) ? { session, id } : null;
}

/**
 * Gerbang utama area member.
 * Role di JWT bisa basi, jadi akses dicek ulang ke DB pada setiap request.
 * `aksesAktifAt` hanya ditulis admin saat pembayaran terverifikasi.
 */
export async function requirePesertaAktif() {
  const peserta = await requirePeserta();
  if (!peserta) return null;

  const row = await prisma.pendaftaran.findUnique({
    where: { id: peserta.id },
    select: { id: true, aksesAktifAt: true },
  });
  return row?.aksesAktifAt ? peserta : null;
}
