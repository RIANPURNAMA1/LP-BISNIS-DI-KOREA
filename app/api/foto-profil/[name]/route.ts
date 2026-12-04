import { readFile } from "node:fs/promises";
import path from "node:path";
import { NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import prisma from "@/lib/db";
import { FOTO_DIR, FOTO_NAME_RE, FOTO_PREFIX, FOTO_TYPES } from "@/lib/foto-profil";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/** Foto profil hanya bisa dilihat pemiliknya atau admin. */
export async function GET(_req: Request, { params }: { params: { name: string } }) {
  try {
    const session = await auth();
    const user = session?.user as { id?: string; role?: string } | undefined;
    if (!user?.role) return new NextResponse("Tidak terautentikasi.", { status: 401 });

    const name = decodeURIComponent(params.name);
    if (!FOTO_NAME_RE.test(name)) return new NextResponse("Tidak ditemukan.", { status: 404 });

    const pemilik = await prisma.pendaftaran.findFirst({
      where: { fotoProfil: `${FOTO_PREFIX}${name}` },
      select: { id: true },
    });
    if (!pemilik) return new NextResponse("Tidak ditemukan.", { status: 404 });

    const idPeserta = parseInt(user.id ?? "", 10);
    const boleh = user.role === "admin" || (user.role === "peserta" && idPeserta === pemilik.id);
    if (!boleh) return new NextResponse("Tidak ditemukan.", { status: 404 });

    const buf = await readFile(path.join(FOTO_DIR, name));
    return new NextResponse(buf, {
      headers: {
        "Content-Type": FOTO_TYPES[name.split(".").pop()!.toLowerCase()],
        // Nama file unik per unggahan, jadi aman di-cache; private karena data pribadi.
        "Cache-Control": "private, max-age=31536000, immutable",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch {
    return new NextResponse("Tidak ditemukan.", { status: 404 });
  }
}
