"use client";

import { useEffect, useState } from "react";
import { AlertCircle, Clock } from "lucide-react";
import { formatRupiah, nominalBayar } from "@/lib/pembayaran-konstanta";

/**
 * Hitung mundur batas bayar. Sebelum mounting (SSR) dianggap belum habis,
 * supaya tampilan server dan klien tidak berbeda.
 */
export function useBatasBayar(batasBayarAt: string | null) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = window.setInterval(() => setNow(Date.now()), 1000);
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
}: {
  kodeBayar: string;
  harga: number;
  sisaMs: number | null;
  habis: boolean;
}) {
  if (habis) {
    return (
      <div className="flex items-start gap-3 max-lg:rounded-2xl rounded-md border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-4">
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
        <p className="text-sm leading-6 text-red-700 dark:text-red-300">
          Batas 24 jam untuk aktivasi akun sudah habis. Silakan hubungi admin untuk dibantu.
        </p>
      </div>
    );
  }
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
