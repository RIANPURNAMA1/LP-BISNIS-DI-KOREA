"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, CreditCard, X } from "lucide-react";
import { formatRupiah, nominalBayar } from "@/lib/pembayaran-konstanta";
import type { PembayaranRingkas } from "@/lib/pembayaran";
import FormAktivasi from "@/app/pembayaran/FormAktivasi";
import BatasBayarInfo, { useBatasBayar, type BatasBaru } from "@/app/pembayaran/BatasBayar";

type Props = {
  nama: string;
  whatsapp: string;
  email: string;
  rekening: { bankNama: string; bankNo: string; bankAtasNama: string };
  grupUmum: { nama: string; deskripsi: string; url: string };
  pembayaran: PembayaranRingkas | null;
  kodeBayar: string;
  /** Harga aktivasi dasar (diatur admin), belum termasuk kode unik. */
  harga: number;
  batasBayarAt: string | null;
};

/**
 * Kartu aktivasi di ruang member untuk peserta yang belum mengirim bukti.
 * Form pembayaran dibuka sebagai popup. Tidak ada popup pengingat berkala.
 */
export default function KartuAktivasi(props: Props) {
  const router = useRouter();
  const [buka, setBuka] = useState(false);
  // Hasil aktivasi ulang dipakai langsung (tanpa menunggu refresh) agar popup pembayaran bisa segera dibuka.
  const [baru, setBaru] = useState<BatasBaru | null>(null);
  useEffect(() => setBaru(null), [props.batasBayarAt, props.kodeBayar]);
  const batasBayarAt = baru?.batasBayarAt ?? props.batasBayarAt;
  const kodeBayar = baru?.kodeBayar || props.kodeBayar;
  const data = { ...props, batasBayarAt, kodeBayar };
  const { habis, sisaMs } = useBatasBayar(batasBayarAt);

  function aktivasiUlangBerhasil(b: BatasBaru) {
    setBaru(b);
    setBuka(true);
  }

  function selesaiBayar() {
    setBuka(false);
    router.refresh();
  }

  return (
    <>
      <section className="mb-8 max-lg:rounded-3xl rounded-md border border-[#0052A4]/20 bg-white dark:bg-slate-900 p-6 shadow-sm">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-start">
          <span className="grid h-11 w-11 shrink-0 place-items-center max-lg:rounded-2xl rounded-md bg-[#0052A4]/10 dark:bg-sky-400/15 text-[#0052A4] dark:text-sky-400">
            <CreditCard className="h-5 w-5" />
          </span>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-lg font-bold text-slate-900 dark:text-slate-50">
                {habis ? "Waktu aktivasi sudah habis" : "Selesaikan pembayaran untuk aktivasi akun"}
              </h2>
              <span className="max-lg:rounded-full rounded-md bg-amber-50 dark:bg-amber-500/10 px-2.5 py-1 text-xs font-semibold text-amber-700 dark:text-amber-400">
                Belum aktif
              </span>
            </div>
            {!habis && (
              <p className="mt-1.5 max-w-2xl text-sm leading-6 text-slate-600 dark:text-slate-300">
                Transfer biaya layanan <b className="text-slate-900 dark:text-slate-50">{formatRupiah(nominalBayar(kodeBayar, props.harga))}</b>{" "}
                lalu unggah bukti transfer. Setelah admin memverifikasi, video, grup, dan jadwal
                konsultasi lanjutan otomatis terbuka.
              </p>
            )}
            <div className="mt-4">
              <BatasBayarInfo kodeBayar={kodeBayar} harga={props.harga} sisaMs={sisaMs} habis={habis} onAktivasiUlang={aktivasiUlangBerhasil} />
            </div>
            {!habis && (
              <div className="mt-4 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setBuka(true)}
                  className="inline-flex items-center gap-2 max-lg:rounded-2xl rounded-md bg-[#0052A4] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#00438a]"
                >
                  Aktivasi Akun Peserta <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            )}
          </div>
        </div>
      </section>

      {buka && !habis && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-slate-900/60 p-3 sm:p-6"
          role="dialog"
          aria-modal="true"
          aria-label="Aktifasi Akun Peserta"
          onClick={(e) => {
            if (e.target === e.currentTarget) setBuka(false);
          }}
        >
          <div className="relative my-2 w-full max-w-2xl rounded-md bg-[#EEF1F8] shadow-2xl dark:bg-slate-950 dark:ring-1 dark:ring-slate-700">
            <button
              type="button"
              onClick={() => setBuka(false)}
              aria-label="Tutup"
              className="absolute right-3 top-3 z-10 grid h-9 w-9 place-items-center rounded-md bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 shadow-sm ring-1 ring-slate-200 dark:ring-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/60"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="px-4 py-5 sm:px-6 sm:py-6">
              <FormAktivasi {...data} onSelesai={selesaiBayar} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
