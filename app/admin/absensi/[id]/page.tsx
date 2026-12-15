"use client";

import { Fragment, useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  AlertCircle,
  ArrowLeft,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Loader2,
  MessageCircle,
  RotateCcw,
  UserX,
} from "lucide-react";
import { formatTanggal } from "@/lib/jadwal-format";
import { posisiLabel } from "@/lib/posisi";

type Kehadiran = "" | "hadir" | "tidak_hadir";
type Peserta = {
  sesiId: number;
  status: string;
  kehadiran: Kehadiran;
  alasanTidakHadir: string | null;
  absenAt: string | null;
  pendaftaran: {
    id: number;
    nama: string;
    whatsapp: string;
    email: string;
    posisiKonsultasi: string | null;
    aksesAktif: boolean;
  };
};
type Slot = { id: number; kategori: string; tanggal: string; jam: string; kuota: number; aktif: boolean };
type Msg = { ok: boolean; text: string } | null;

/** Pilihan cepat keterangan tidak hadir (admin tetap bisa menulis sendiri). */
const ALASAN_CEPAT = ["Sakit", "Ada urusan mendadak", "Tidak bisa dihubungi", "Lupa jadwal", "Kendala sinyal/teknis", "Minta jadwal ulang"];

// Gaya sel tabel, sama dengan tabel Data Pendaftar (kotak-kotak, header abu).
const TH = "whitespace-nowrap border-y border-r border-slate-200 bg-slate-100 px-3 py-3 font-medium";
const TD = "whitespace-nowrap border-b border-r border-slate-200 px-3 py-3 group-hover:brightness-[0.98]";

const waLink = (no: string) => `https://wa.me/${no.replace(/\D/g, "").replace(/^0/, "62")}`;

export default function AbsensiSlot() {
  const { id } = useParams<{ id: string }>();
  const [slot, setSlot] = useState<Slot | null>(null);
  const [peserta, setPeserta] = useState<Peserta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [simpan, setSimpan] = useState<number | null>(null);
  const [massal, setMassal] = useState(false);
  const [msg, setMsg] = useState<Msg>(null);
  /** Draf keterangan tidak hadir per sesi (belum disimpan). */
  const [draf, setDraf] = useState<Record<number, string>>({});

  const muat = useCallback(() => {
    setLoading(true);
    setError("");
    fetch(`/api/admin/absensi/${id}`, { cache: "no-store" })
      .then((r) => r.json())
      .then((j) => {
        if (!j.success) throw new Error(j.error || "Gagal memuat peserta.");
        setSlot(j.data.slot);
        setPeserta(j.data.peserta);
        setDraf({});
      })
      .catch((e) => setError(e instanceof Error ? e.message : "Gagal memuat peserta."))
      .finally(() => setLoading(false));
  }, [id]);

  useEffect(muat, [muat]);

  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(() => setMsg(null), 3000);
    return () => clearTimeout(t);
  }, [msg]);

  async function kirim(sesiId: number, kehadiran: Kehadiran, alasan = "") {
    const res = await fetch(`/api/admin/absensi/sesi/${sesiId}`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ kehadiran, alasan }),
    });
    const j = await res.json().catch(() => null);
    if (!res.ok || !j?.success) throw new Error(j?.error || "Absensi gagal disimpan.");
    return j.data as { kehadiran: Kehadiran; alasanTidakHadir: string | null; absenAt: string | null };
  }

  async function ubah(p: Peserta, kehadiran: Kehadiran, alasan = "") {
    setSimpan(p.sesiId);
    try {
      const d = await kirim(p.sesiId, kehadiran, alasan);
      setPeserta((list) => list.map((x) => (x.sesiId === p.sesiId ? { ...x, ...d } : x)));
      setDraf((m) => {
        const n = { ...m };
        delete n[p.sesiId];
        return n;
      });
      setMsg({
        ok: true,
        text:
          kehadiran === "hadir"
            ? `${p.pendaftaran.nama} ditandai Hadir BP.`
            : kehadiran === "tidak_hadir"
              ? `${p.pendaftaran.nama} ditandai Tidak Hadir BP.`
              : `Absen ${p.pendaftaran.nama} dibatalkan.`,
      });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? e.message : "Absensi gagal disimpan." });
    } finally {
      setSimpan(null);
    }
  }

  async function semuaHadir() {
    const target = peserta.filter((p) => p.kehadiran === "");
    if (target.length === 0) return;
    setMassal(true);
    let gagal = 0;
    for (const p of target) {
      try {
        const d = await kirim(p.sesiId, "hadir");
        setPeserta((list) => list.map((x) => (x.sesiId === p.sesiId ? { ...x, ...d } : x)));
      } catch {
        gagal++;
      }
    }
    setMassal(false);
    setMsg(
      gagal
        ? { ok: false, text: `${target.length - gagal} peserta ditandai hadir, ${gagal} gagal disimpan.` }
        : { ok: true, text: `${target.length} peserta ditandai Hadir BP.` },
    );
  }

  const hadir = peserta.filter((p) => p.kehadiran === "hadir").length;
  const tidakHadir = peserta.filter((p) => p.kehadiran === "tidak_hadir").length;
  const belum = peserta.length - hadir - tidakHadir;

  return (
    <div className="mx-auto max-w-6xl space-y-4">
      <Link href="/admin/absensi" className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-500 hover:text-[#0052A4]">
        <ArrowLeft className="h-4 w-4" /> Kembali ke daftar jadwal BP
      </Link>

      {msg && (
        <div
          role={msg.ok ? "status" : "alert"}
          className={`sticky top-2 z-30 flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium shadow-sm ring-1 ${
            msg.ok ? "bg-emerald-50 text-emerald-800 ring-emerald-200" : "bg-red-50 text-red-700 ring-red-200"
          }`}
        >
          {msg.ok ? <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> : <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />}
          <span className="flex-1">{msg.text}</span>
        </div>
      )}

      {error ? (
        <p role="alert" className="flex items-center gap-2 rounded-lg bg-red-50 px-3.5 py-2.5 text-sm font-medium text-red-700 ring-1 ring-red-200">
          <AlertCircle className="h-4 w-4 shrink-0" /> {error}
        </p>
      ) : loading && !slot ? (
        <div className="flex items-center justify-center gap-2 py-16 text-sm text-slate-500">
          <Loader2 className="h-4 w-4 animate-spin" /> Memuat peserta...
        </div>
      ) : (
        slot && (
          <>
            <header className="rounded-xl bg-white p-4 shadow-sm ring-1 ring-slate-200/70">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-xs font-semibold uppercase tracking-wide text-[#0052A4]">Absensi BP · Kategori {slot.kategori}</p>
                  <h1 className="mt-1 flex items-center gap-2 text-base font-bold text-slate-900">
                    <CalendarDays className="h-4 w-4 text-[#0052A4]" /> {formatTanggal(slot.tanggal)}
                    <span className="inline-flex items-center gap-1 text-sm font-medium text-slate-500">
                      <Clock className="h-3.5 w-3.5" /> {slot.jam} WIB
                    </span>
                  </h1>
                  <p className="mt-0.5 text-xs text-slate-500">{posisiLabel(slot.kategori)}</p>
                </div>
                <button
                  type="button"
                  onClick={semuaHadir}
                  disabled={massal || belum === 0}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-lg bg-emerald-600 px-3.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:cursor-not-allowed disabled:opacity-50 sm:w-auto"
                >
                  {massal ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Check className="h-3.5 w-3.5" />}
                  Tandai semua hadir{belum > 0 ? ` (${belum})` : ""}
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2 border-t border-slate-100 pt-3 text-center sm:grid-cols-4">
                {[
                  { label: "Peserta", v: peserta.length, c: "text-slate-900" },
                  { label: "Hadir BP", v: hadir, c: "text-emerald-600" },
                  { label: "Tidak Hadir BP", v: tidakHadir, c: "text-rose-600" },
                  { label: "Belum diabsen", v: belum, c: "text-amber-600" },
                ].map((k) => (
                  <div key={k.label} className="rounded-lg bg-slate-50 px-2 py-2">
                    <p className={`text-lg font-bold ${k.c}`}>{k.v}</p>
                    <p className="text-[11px] font-medium text-slate-500">{k.label}</p>
                  </div>
                ))}
              </div>
            </header>

            {peserta.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 bg-white px-4 py-14 text-center text-sm text-slate-500">
                Belum ada peserta di jadwal BP ini.
              </div>
            ) : (
              // Tabel kotak-kotak (gaya tabel Data Pendaftar); geser ke samping di HP, kolom Aksi menempel di kanan.
              <div className="overflow-x-auto rounded-xl bg-white p-2 shadow-sm ring-1 ring-slate-200/70 sm:p-3">
                <table className="w-full min-w-[920px] border-separate border-spacing-0 text-left text-[13px]">
                  <thead>
                    <tr className="text-xs font-medium text-slate-500">
                      <th className={`${TH} w-14 rounded-l-lg border-l text-center`}>Hadir</th>
                      <th className={`${TH} w-10`}>#</th>
                      <th className={TH}>Nama</th>
                      <th className={TH}>WhatsApp</th>
                      <th className={TH}>Email</th>
                      <th className={TH}>Status absen</th>
                      <th className={TH}>Keterangan</th>
                      <th className={TH}>Diabsen</th>
                      <th className={`${TH} sticky right-0 z-10 rounded-r-lg border-l text-right`}>Aksi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {peserta.map((p, i) => {
                      const d = p.pendaftaran;
                      const busy = simpan === p.sesiId || massal;
                      const isHadir = p.kehadiran === "hadir";
                      const isTidak = p.kehadiran === "tidak_hadir";
                      const sedangIsiAlasan = draf[p.sesiId] !== undefined;
                      const alasan = draf[p.sesiId] ?? p.alasanTidakHadir ?? "";
                      const bg = isHadir ? "bg-emerald-50/40" : isTidak ? "bg-rose-50/40" : "bg-white";
                      const bgSolid = isHadir ? "bg-[#f3fbf7]" : isTidak ? "bg-[#fef6f7]" : "bg-white"; // kolom sticky harus tidak transparan
                      return (
                        <Fragment key={p.sesiId}>
                          <tr className="group">
                            <td className={`${TD} ${bg} border-l text-center`}>
                              <button
                                type="button"
                                role="checkbox"
                                aria-checked={isHadir}
                                aria-label={`Hadir: ${d.nama}`}
                                disabled={busy}
                                onClick={() => ubah(p, isHadir ? "" : "hadir")}
                                className={`inline-grid h-7 w-7 place-items-center rounded-md border-2 align-middle transition disabled:opacity-60 ${
                                  isHadir ? "border-emerald-600 bg-emerald-600 text-white" : "border-slate-300 bg-white text-transparent hover:border-emerald-500"
                                }`}
                              >
                                {simpan === p.sesiId ? <Loader2 className="h-4 w-4 animate-spin text-slate-400" /> : <Check className="h-4 w-4" strokeWidth={3} />}
                              </button>
                            </td>
                            <td className={`${TD} ${bg} text-slate-400`}>{i + 1}</td>
                            <td className={`${TD} ${bg} font-medium`}>
                              <Link href={`/admin/pendaftaran/${d.id}`} className="text-slate-900 hover:text-[#0052A4] hover:underline">{d.nama}</Link>
                            </td>
                            <td className={`${TD} ${bg}`}>
                              <a href={waLink(d.whatsapp)} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 font-mono text-xs text-slate-600 hover:text-emerald-600">
                                <MessageCircle className="h-3.5 w-3.5" /> {d.whatsapp}
                              </a>
                            </td>
                            <td className={`${TD} ${bg} max-w-[220px] truncate text-slate-600`} title={d.email}>{d.email || "-"}</td>
                            <td className={`${TD} ${bg}`}>
                              {isHadir && <span className="rounded-full bg-emerald-600 px-2.5 py-0.5 text-[11px] font-semibold text-white">Hadir BP</span>}
                              {isTidak && <span className="rounded-full bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">Tidak Hadir BP</span>}
                              {!p.kehadiran && <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">Belum diabsen</span>}
                            </td>
                            <td className={`${TD} ${bg} max-w-[240px] truncate text-xs text-slate-600`} title={p.alasanTidakHadir ?? ""}>
                              {isTidak ? p.alasanTidakHadir || <span className="text-slate-400">Belum diisi</span> : "-"}
                            </td>
                            <td className={`${TD} ${bg} text-xs text-slate-500`}>
                              {p.absenAt ? new Date(p.absenAt).toLocaleString("id-ID", { dateStyle: "medium", timeStyle: "short" }) : "-"}
                            </td>
                            <td className={`${TD} ${bgSolid} sticky right-0 z-[1] border-l text-right`}>
                              <div className="flex justify-end gap-1.5">
                                <button
                                  type="button"
                                  disabled={busy}
                                  onClick={() => setDraf((m) => ({ ...m, [p.sesiId]: m[p.sesiId] ?? p.alasanTidakHadir ?? "" }))}
                                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-rose-200 bg-white px-2.5 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-60"
                                >
                                  <UserX className="h-3.5 w-3.5" /> {isTidak ? "Ubah ket." : "Tidak hadir"}
                                </button>
                                {p.kehadiran && (
                                  <button
                                    type="button"
                                    disabled={busy}
                                    onClick={() => ubah(p, "")}
                                    title="Batalkan absen"
                                    className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                                  >
                                    <RotateCcw className="h-3.5 w-3.5" /> Reset
                                  </button>
                                )}
                              </div>
                            </td>
                          </tr>

                          {/* Baris isian keterangan tidak hadir */}
                          {sedangIsiAlasan && (
                            <tr>
                              <td colSpan={9} className="border-b border-l border-r border-slate-200 bg-rose-50/60 px-3 py-3">
                                <div className="sticky left-0 max-w-[calc(100vw-4rem)] sm:max-w-2xl">
                                  <label htmlFor={`alasan-${p.sesiId}`} className="text-xs font-semibold text-rose-800">
                                    Keterangan kenapa {d.nama} tidak hadir
                                  </label>
                                  <div className="mt-1.5 flex flex-wrap gap-1.5">
                                    {ALASAN_CEPAT.map((a) => (
                                      <button
                                        key={a}
                                        type="button"
                                        onClick={() => setDraf((m) => ({ ...m, [p.sesiId]: a }))}
                                        className={`rounded-full px-2.5 py-1 text-[11px] font-medium ring-1 transition ${
                                          alasan === a ? "bg-rose-600 text-white ring-rose-600" : "bg-white text-rose-700 ring-rose-200 hover:bg-rose-50"
                                        }`}
                                      >
                                        {a}
                                      </button>
                                    ))}
                                  </div>
                                  <textarea
                                    id={`alasan-${p.sesiId}`}
                                    value={alasan}
                                    maxLength={500}
                                    onChange={(e) => setDraf((m) => ({ ...m, [p.sesiId]: e.target.value }))}
                                    placeholder="Tulis keterangan, mis. izin karena sakit / tidak bisa dihubungi..."
                                    className="mt-2 min-h-[64px] w-full rounded-lg border border-rose-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-rose-400 focus:outline-none focus:ring-2 focus:ring-rose-100"
                                  />
                                  <div className="mt-2 flex justify-end gap-2">
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setDraf((m) => {
                                          const n = { ...m };
                                          delete n[p.sesiId];
                                          return n;
                                        })
                                      }
                                      className="h-8 rounded-lg px-3 text-xs font-semibold text-slate-500 hover:bg-white"
                                    >
                                      Batal
                                    </button>
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => ubah(p, "tidak_hadir", alasan)}
                                      className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-rose-600 px-3 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                                    >
                                      {simpan === p.sesiId && <Loader2 className="h-3.5 w-3.5 animate-spin" />} Simpan tidak hadir
                                    </button>
                                  </div>
                                </div>
                              </td>
                            </tr>
                          )}
                        </Fragment>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </>
        )
      )}
    </div>
  );
}
