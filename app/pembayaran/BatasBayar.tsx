"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, Clock, Loader2, RotateCcw } from "lucide-react";
import { formatRupiah, nominalBayar } from "@/lib/pembayaran-konstanta";

/** Selisih jam server − jam perangkat (ms), diisi dari respons API aktivasi ulang. */
let selisihServer = 0;
const sekarang = () => Date.now() + selisihServer;

export type BatasBaru = { batasBayarAt: string; kodeBayar: string | null };

/**
 * Hitung mundur batas bayar. Sebelum mounting (SSR) dianggap belum habis,
 * supaya tampilan server dan klien tidak berbeda.
 */
export function useBatasBayar(batasBayarAt: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(sekarang());
    const t = window.setInterval(() => setNow(sekarang()), 1000);
    return () => window.clearInterval(t);
  }, []);
  if (!batasBayarAt || now === null) return { habis: false, sisaMs: null as number | null };
  const sisa = Date.parse(batasBayarAt) - now;
  return { habis: sisa <= 0, sisaMs: Math.max(0, sisa) };
}

function formatSisa(ms: number) {
  const total = Math.floor(ms / 1000);
  const jam = Math.floor(total / 3600);
  const menit = Math.floor((total % 3600) / 60);
  const detik = total % 60;
  const p = (n: number) => String(n).padStart(2, "0");
  return `${p(jam)}:${p(menit)}:${p(detik)}`;
}

/** Nominal transfer dengan kode unik (mis. Rp99.011) + sisa waktu (atau pesan habis). */
export default function BatasBayarInfo({
  kodeBayar,
  harga,
  sisaMs,
  habis,
  onAktivasiUlang,
}: {
  kodeBayar: string;
  harga: number;
  sisaMs: number | null;
  habis: boolean;
  /** Dipanggil setelah aktivasi ulang berhasil, mis. untuk langsung membuka popup pembayaran. */
  onAktivasiUlang?: (b: BatasBaru) => void;
}) {
  if (habis) return <AktivasiUlang onBerhasil={onAktivasiUlang} />;
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {kodeBayar && (
        <div className="max-lg:rounded-2xl rounded-md border border-[#0052A4]/20 bg-white dark:bg-slate-900 p-4">
          <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
            Nominal transfer (sudah termasuk kode unik)
          </p>
          <p className="mt-1 font-mono text-lg font-bold tracking-wide text-[#0052A4] dark:text-sky-400">
            {formatRupiah(nominalBayar(kodeBayar, harga))}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Transfer persis sesuai nominal ini. Kode unik: {kodeBayar}
          </p>
        </div>
      )}
      {sisaMs !== null && (
        <div className="max-lg:rounded-2xl rounded-md border border-amber-200 dark:border-amber-500/30 bg-amber-50 dark:bg-amber-500/10 p-4">
          <p className="flex items-center gap-1.5 text-xs font-medium text-amber-700 dark:text-amber-400">
            <Clock className="h-3.5 w-3.5" /> Sisa waktu bayar (24 jam)
          </p>
          <p className="mt-1 font-mono text-lg font-bold tabular-nums text-amber-800 dark:text-amber-300">
            {formatSisa(sisaMs)}
          </p>
        </div>
      )}
    </div>
  );
}

/**
 * Waktu bayar habis: peserta bisa membuka lagi form pembayaran sendiri.
 * Klik "Aktivasi Ulang" → batas bayar 24 jam dihitung ulang dari sekarang.
 */
function AktivasiUlang({ onBerhasil }: { onBerhasil?: (b: BatasBaru) => void }) {
  const router = useRouter();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  async function aktivasiUlang() {
    setLoading(true);
    setError("");
    try {
      const res = await fetch("/api/peserta/aktivasi-ulang", { method: "POST" });
      const json = await res.json().catch(() => null);
      const data = json?.data as (BatasBaru & { serverNow?: string }) | undefined;
      // 409 + data = batas sudah diperbarui (tab lain) atau masih berjalan menurut jam server → lanjut seperti berhasil.
      if (!(res.ok || (res.status === 409 && data?.batasBayarAt))) {
        if (res.status === 401) throw new Error("Sesi login Anda berakhir. Silakan muat ulang halaman lalu login kembali.");
        throw new Error(json?.error || `Gagal mengaktifkan ulang (kode ${res.status}). Coba lagi.`);
      }
      if (data?.serverNow) selisihServer = Date.parse(data.serverNow) - Date.now();
      if (data?.batasBayarAt) onBerhasil?.({ batasBayarAt: data.batasBayarAt, kodeBayar: data.kodeBayar ?? null });
      setLoading(false);
      router.refresh();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Gagal mengaktifkan ulang. Coba lagi.");
      setLoading(false);
    }
  }

  return (
    <div className="max-lg:rounded-2xl rounded-md border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-4">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
        <p className="text-sm leading-6 text-red-700 dark:text-red-300">
          Batas 24 jam untuk aktivasi akun sudah habis. Klik <b>Aktivasi Ulang</b> untuk membuka
          kembali form pembayaran dengan waktu 24 jam yang baru.
        </p>
      </div>
      <button
        type="button"
        onClick={aktivasiUlang}
        disabled={loading}
        className="mt-3 inline-flex items-center gap-2 max-lg:rounded-2xl rounded-md bg-[#0052A4] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#00438a] disabled:opacity-60"
      >
        {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
        Aktivasi Ulang
      </button>
      {error && <p className="mt-2 text-sm text-red-700 dark:text-red-300">{error}</p>}
    </div>
  );
}
