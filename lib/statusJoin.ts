import prisma from "@/lib/db";
import { EVENT_OPTIONS, type StatusOption } from "@/lib/event";

const urut = [{ urutan: "asc" as const }, { id: "asc" as const }];

/** Daftar status terurut. Mengisi data bawaan bila tabel masih kosong. */
export async function getStatusJoin(): Promise<StatusOption[]> {
  let rows = await prisma.statusJoin.findMany({ orderBy: urut });
  if (rows.length === 0) {
    await prisma.statusJoin.createMany({
      data: EVENT_OPTIONS.map((o, i) => ({
        value: o.value,
        label: o.label,
        warna: o.warna,
        urutan: i + 1,
        sistem: !!o.sistem,
      })),
      skipDuplicates: true,
    });
    rows = await prisma.statusJoin.findMany({ orderBy: urut });
  }
  return rows.map((r) => ({ value: r.value, label: r.label, warna: r.warna, sistem: r.sistem }));
}

/**
 * Filter dari query string: "" = semua, "belum" = belum ikut,
 * selain itu harus salah satu nilai status yang ada.
 */
export function statusWhere(filter: string | null | undefined, list: StatusOption[]) {
  const f = (filter ?? "").trim();
  if (!f) return {};
  if (f === "belum") return { eventStatus: "" };
  if (list.some((o) => o.value === f)) return { eventStatus: f };
  return {};
}
