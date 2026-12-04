"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Copy,
  CreditCard,
  ExternalLink,
  Loader2,
  RefreshCw,
} from "lucide-react";
import FormKupon from "./FormKupon";
import BatasBayarInfo, { useBatasBayar } from "./BatasBayar";
import {
  BANK_LIST,
  EWALLET_LIST,
  formatRupiah,
  nominalBayar,
  STATUS_BAYAR,
} from "@/lib/pembayaran-konstanta";
import type { PembayaranRingkas } from "@/lib/pembayaran";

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
  /** ISO string; null = data lama tanpa batas waktu. */
  batasBayarAt: string | null;
  /** Dipakai saat form tampil di popup: tutup popup alih-alih pindah halaman. */
  onSelesai?: () => void;
};

const input =
  "mt-1.5 h-11 w-full rounded-md border border-slate-300 dark:border-slate-600 bg-white dark:bg-slate-900 px-3.5 text-sm text-slate-900 dark:text-slate-50 placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:border-[#0052A4] dark:focus:border-sky-400 focus:outline-none focus:ring-2 focus:ring-[#0052A4]/20";

export default function FormAktivasi({
  nama,
  whatsapp,
  email,
  rekening,
  grupUmum,
  pembayaran,
  kodeBayar,
  harga,
  batasBayarAt,
  onSelesai,
}: Props) {
  const router = useRouter();
  const { habis, sisaMs } = useBatasBayar(batasBayarAt);
  const [status, setStatus] = useState(pembayaran?.status ?? "");
  const [namaChannel, setNamaChannel] = useState<string>(BANK_LIST[0]);
  const [namaPengirim, setNamaPengirim] = useState(nama);
  const [bukti, setBukti] = useState<File | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [disalin, setDisalin] = useState(false);

  useEffect(() => {
    setStatus(pembayaran?.status ?? "");
  }, [pembayaran?.status]);

  async function salinNoRekening() {
    if (!rekening.bankNo) return;
    try {
      await navigator.clipboard.writeText(rekening.bankNo);
      setDisalin(true);
      window.setTimeout(() => setDisalin(false), 1800);
    } catch {
      setDisalin(false);
    }
  }

  async function kirimBukti(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    if (!bukti) {
      setError("Unggah bukti transfer terlebih dahulu.");
      return;
    }

    setLoading(true);
    try {
      const form = new FormData();
      form.set("metode", "bank");
      form.set("namaChannel", namaChannel);
      form.set("namaPengirim", namaPengirim.trim());
      form.set("bukti", bukti);

      const res = await fetch("/api/pembayaran/bukti", {
        method: "POST",
        body: form,
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal mengirim bukti. Coba lagi.");
      }
      setBukti(null);
      if (onSelesai) onSelesai();
      else router.push("/peserta");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengirim bukti. Coba lagi.");
    } finally {
      setLoading(false);
    }
  }

  // Kupon membuka akses langsung: popup ditutup, atau pindah ke ruang member.
  function kuponBerhasil() {
    if (onSelesai) onSelesai();
    else {
      router.push("/peserta");
      router.refresh();
    }
  }

  const menunggu = status === "menunggu";
  const dikonfirmasi = status === "dikonfirmasi";
  const ditolak = status === "ditolak";

  return (
    <div className="space-y-5">
      <section className="flex items-start gap-3">
        <span className="mt-0.5 grid h-9 w-9 shrink-0 place-items-center rounded-md bg-[#0052A4]/10 dark:bg-sky-400/15 text-[#0052A4] dark:text-sky-400">
          <CreditCard className="h-5 w-5" />
        </span>
        <div>
          <h1 className="text-xl font-bold leading-snug tracking-tight text-slate-900 dark:text-slate-50 sm:text-2xl">
            Aktifasi Akun Peserta
          </h1>
          <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
            Untuk masuk ke ruang member, transfer biaya layanan{" "}
            <b className="text-slate-900 dark:text-slate-50">{formatRupiah(nominalBayar(kodeBayar, harga))}</b> lalu unggah
            bukti transfernya. Akun Anda aktif setelah admin memverifikasi pembayaran.
          </p>
        </div>
      </section>

      {!dikonfirmasi && !menunggu && (
        <BatasBayarInfo kodeBayar={kodeBayar} harga={harga} sisaMs={sisaMs} habis={habis} />
      )}

      {dikonfirmasi ? (
        <div className="rounded-md border border-emerald-200 dark:border-emerald-500/30 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <CheckCircle2 className="mt-0.5 h-6 w-6 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <div>
              <h2 className="font-bold text-slate-900 dark:text-slate-50">Pembayaran dikonfirmasi</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                Akun Anda sudah aktif. Silakan masuk ke halaman peserta.
              </p>
              <a
                href="/peserta"
                className="mt-4 inline-flex items-center gap-2 rounded-md bg-[#0052A4] px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-[#00438a]"
              >
                Masuk ke Halaman Peserta <ArrowRight className="h-4 w-4" />
              </a>
            </div>
          </div>
        </div>
      ) : menunggu ? (
        <div className="rounded-md border border-amber-200 dark:border-amber-500/30 bg-white dark:bg-slate-900 p-6 shadow-sm">
          <div className="flex items-start gap-3">
            <Loader2 className="mt-0.5 h-6 w-6 shrink-0 animate-spin text-amber-600 dark:text-amber-400" />
            <div>
              <h2 className="font-bold text-slate-900 dark:text-slate-50">Menunggu verifikasi admin</h2>
              <p className="mt-1 text-sm leading-6 text-slate-600 dark:text-slate-300">
                Bukti transfer Anda sudah kami terima. Akses peserta akan terbuka otomatis
                setelah admin menyetujui pembayaran. Biasanya memakan waktu beberapa saat.
              </p>
              <button
                type="button"
                onClick={() => router.refresh()}
                className="mt-4 inline-flex items-center gap-2 rounded-md border border-slate-300 dark:border-slate-600 px-5 py-2.5 text-sm font-semibold text-slate-700 dark:text-slate-200 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/60"
              >
                <RefreshCw className="h-4 w-4" /> Cek status terbaru
              </button>
            </div>
          </div>
          <div className="mt-5 border-t border-amber-100 dark:border-amber-500/20 pt-5">
            <FormKupon onBerhasil={kuponBerhasil} />
          </div>
        </div>
      ) : (
        <>
          <FormKupon onBerhasil={kuponBerhasil} />
          {ditolak && (
            <div className="rounded-md border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 p-5">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600 dark:text-red-400" />
                <div>
                  <h2 className="font-bold text-red-800 dark:text-red-300">Bukti perlu diperbaiki</h2>
                  <p className="mt-1 text-sm leading-6 text-red-700 dark:text-red-300">
                    {pembayaran?.catatanAdmin ||
                      "Admin tidak dapat memverifikasi bukti Anda. Silakan unggah ulang."}
                  </p>
                </div>
              </div>
            </div>
          )}

          {!habis && (
          <>
          <section className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">1. Transfer ke rekening berikut</h2>
            <div className="mt-3 rounded-md bg-slate-50 dark:bg-slate-800/60 p-4">
              <dl className="space-y-2 text-sm">
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Bank</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-50">
                    {rekening.bankNama || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Nomor rekening</dt>
                  <dd className="flex items-center gap-2 font-semibold text-slate-900 dark:text-slate-50">
                    {rekening.bankNo || "-"}
                    {rekening.bankNo && (
                      <button
                        type="button"
                        onClick={salinNoRekening}
                        className="rounded p-1 text-[#0052A4] dark:text-sky-400 hover:bg-blue-50 dark:hover:bg-sky-400/10"
                        aria-label="Salin nomor rekening"
                      >
                        <Copy className="h-4 w-4" />
                      </button>
                    )}
                  </dd>
                </div>
                <div className="flex justify-between gap-4">
                  <dt className="text-slate-500 dark:text-slate-400">Atas nama</dt>
                  <dd className="font-semibold text-slate-900 dark:text-slate-50">
                    {rekening.bankAtasNama || "-"}
                  </dd>
                </div>
                <div className="flex justify-between gap-4 border-t border-slate-200 dark:border-slate-700 pt-2">
                  <dt className="text-slate-500 dark:text-slate-400">Jumlah</dt>
                  <dd className="font-bold text-[#0052A4] dark:text-sky-400">
                    {formatRupiah(nominalBayar(kodeBayar, harga))}
                  </dd>
                </div>
              </dl>
              {disalin && (
                <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">Nomor rekening disalin.</p>
              )}
            </div>
          </section>

          <section className="rounded-md border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 p-5 shadow-sm sm:p-6">
            <h2 className="text-sm font-bold text-slate-900 dark:text-slate-50">
              2. Unggah bukti transfer {ditolak ? "yang benar" : ""}
            </h2>
            <form onSubmit={kirimBukti} className="mt-4 space-y-4">
              <div>
                <label htmlFor="namaChannel" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Bank / e-wallet pengirim
                </label>
                <select
                  id="namaChannel"
                  value={namaChannel}
                  onChange={(e) => setNamaChannel(e.target.value)}
                  className={input}
                >
                  <optgroup label="Bank">
                    {BANK_LIST.map((bank) => (
                      <option key={bank} value={bank}>
                        {bank}
                      </option>
                    ))}
                  </optgroup>
                  <optgroup label="E-wallet">
                    {EWALLET_LIST.map((e) => (
                      <option key={e} value={e}>
                        {e}
                      </option>
                    ))}
                  </optgroup>
                </select>
              </div>

              <div>
                <label htmlFor="namaPengirim" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Nama pada rekening / akun pengirim
                </label>
                <input
                  id="namaPengirim"
                  value={namaPengirim}
                  onChange={(e) => setNamaPengirim(e.target.value)}
                  required
                  minLength={2}
                  maxLength={255}
                  className={input}
                  placeholder="Nama sesuai bukti transfer"
                />
              </div>

              <div>
                <label htmlFor="bukti" className="block text-xs font-medium text-slate-700 dark:text-slate-200">
                  Gambar bukti transfer (JPG/PNG/WebP, maks. 5 MB)
                </label>
                <input
                  id="bukti"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={(e) => setBukti(e.target.files?.[0] ?? null)}
                  className="mt-1.5 block w-full text-sm text-slate-600 dark:text-slate-300 file:mr-3 file:rounded-md file:border-0 file:bg-[#0052A4] file:px-4 file:py-2.5 file:text-sm file:font-semibold file:text-white hover:file:bg-[#00438a]"
                />
              </div>

              {error && (
                <div
                  role="alert"
                  className="flex items-center gap-2 rounded-md border border-red-200 dark:border-red-500/30 bg-red-50 dark:bg-red-500/10 px-3 py-2.5 text-sm text-red-700 dark:text-red-300"
                >
                  <AlertCircle className="h-4 w-4 shrink-0" /> {error}
                </div>
              )}

              <button
                type="submit"
                disabled={loading}
                className="flex h-11 w-full items-center justify-center gap-2 rounded-md bg-[#0052A4] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#00438a] disabled:opacity-60"
              >
                {loading && <Loader2 className="h-4 w-4 animate-spin" />}
                {ditolak ? "Unggah Ulang Bukti" : "Kirim Bukti Pembayaran"}
              </button>
            </form>
          </section>
          </>
          )}
        </>
      )}

      {pembayaran && (
        <p className="text-center text-xs text-slate-500 dark:text-slate-400">
          Status terakhir: {STATUS_BAYAR[status as keyof typeof STATUS_BAYAR] ?? status} &middot;{" "}
          {new Date(pembayaran.createdAt).toLocaleString("id-ID")}
        </p>
      )}
    </div>
  );
}
