// Status Peserta otomatis, dihitung dari data yang sudah ada (bukan diisi manual).
// Aman dipakai di client maupun server (tanpa Prisma).

export type StatusPesertaKey = "leads" | "join" | "waiting" | "jadwal";

export const STATUS_PESERTA: Record<StatusPesertaKey, { label: string; tone: string }> = {
  leads: { label: "Leads", tone: "bg-slate-100 text-slate-600" },
  join: { label: "Join Program", tone: "bg-emerald-50 text-emerald-700" },
  waiting: { label: "Waiting List BP", tone: "bg-amber-50 text-amber-700" },
  jadwal: { label: "Jadwal BP", tone: "bg-[#0052A4]/10 text-[#0052A4]" },
};

/** Jadwal yang masih berlaku (belum dibatalkan/ditolak). */
const JADWAL_AKTIF = ["menunggu", "dikonfirmasi", "selesai"];
/** Waitinglist yang masih menunggu slot. */
const WAITING_AKTIF = ["menunggu", "diproses"];

/**
 * Urutan prioritas (paling jauh progresnya yang dipakai):
 * 1. Sudah pilih jadwal konsultasi → Jadwal BP
 * 2. Jadwal penuh, masuk waitinglist → Waiting List BP
 * 3. Sudah bayar (akses aktif) → Join Program
 * 4. Baru isi form → Leads
 */
export function hitungStatusPeserta(p: {
  aksesAktifAt?: string | Date | null;
  jadwalStatus?: string | null;
  waitingStatus?: string | null;
}): StatusPesertaKey {
  if (p.jadwalStatus && JADWAL_AKTIF.includes(p.jadwalStatus)) return "jadwal";
  if (p.waitingStatus && WAITING_AKTIF.includes(p.waitingStatus)) return "waiting";
  if (p.aksesAktifAt) return "join";
  return "leads";
}

export const statusPesertaLabel = (k: StatusPesertaKey | null | undefined) =>
  STATUS_PESERTA[k ?? "leads"]?.label ?? STATUS_PESERTA.leads.label;
