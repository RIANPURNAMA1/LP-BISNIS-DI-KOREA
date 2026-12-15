import prisma from "@/lib/db";
import type { StatusKustom } from "@/lib/status-peserta";

/** Kategori status peserta kustom, urut sesuai pengaturan admin. */
export function ambilStatusKustom(): Promise<StatusKustom[]> {
  return prisma.statusPesertaKustom.findMany({
    orderBy: [{ urutan: "asc" }, { id: "asc" }],
    select: { id: true, label: true, warna: true, urutan: true },
  });
}
