"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Check, ChevronLeft, ChevronRight, Lock, LockOpen, Play, PlayCircle, X } from "lucide-react";
import {
  embedUrl,
  sampulMateri,
  sumberVideo,
  type VideoMateri as Materi,
} from "@/lib/video-materi";

const FOCUS =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0052A4] focus-visible:ring-offset-2 dark:focus-visible:ring-sky-400 dark:focus-visible:ring-offset-slate-900";

const KEY_DIBUKA = "materi-dibuka";

/* ---------------- Thumbnail ---------------- */

export function Thumbnail({ m, no }: { m: Materi; no: number }) {
  const sumber = sumberVideo(m.url);
  const sampul = sampulMateri(m);
  if (sampul) {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={sampul} alt="" loading="lazy" className="absolute inset-0 h-full w-full object-cover" />;
  }
  if (sumber?.kind === "file") {
    // Frame awal video sebagai pratinjau (tanpa memutar audio).
    return (
      <video
        src={`${sumber.src}#t=1`}
        preload="metadata"
        muted
        playsInline
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 h-full w-full object-cover"
      />
    );
  }
  return (
    <div className="absolute inset-0 grid place-items-center bg-gradient-to-br from-[#0C2242] via-[#0A3D7A] to-[#0052A4]">
      <span className="text-3xl font-bold text-white/25 sm:text-4xl">{String(no).padStart(2, "0")}</span>
    </div>
  );
}

/* ---------------- Modal pemutar ---------------- */

function PemutarMateri({
  daftar,
  index,
  onPilih,
  onTutup,
}: {
  daftar: { m: Materi; no: number }[];
  index: number;
  onPilih: (i: number) => void;
  onTutup: () => void;
}) {
  const { m, no } = daftar[index];
  const sumber = sumberVideo(m.url);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onTutup();
    };
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onTutup]);

  const sebelumnya = index > 0 ? index - 1 : null;
  const berikutnya = index < daftar.length - 1 ? index + 1 : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={m.judul}
      className="fixed inset-0 z-[70] flex items-end justify-center bg-slate-950/90 backdrop-blur-sm sm:items-center sm:p-6"
      onClick={(e) => e.target === e.currentTarget && onTutup()}
    >
      <div className="flex max-h-full w-full max-w-4xl flex-col overflow-hidden bg-slate-900 shadow-2xl ring-1 ring-white/10 sm:rounded-md">
        <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
          <div className="min-w-0">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-sky-300">
              Materi {no} dari {daftar.length}
            </p>
            <p className="truncate text-sm font-bold text-white">{m.judul}</p>
          </div>
          <button
            type="button"
            onClick={onTutup}
            aria-label="Tutup video"
            className={`grid h-9 w-9 shrink-0 place-items-center rounded-md bg-white/10 text-white transition-colors hover:bg-white/20 ${FOCUS}`}
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="relative aspect-video w-full bg-black">
          {!sumber ? (
            <p className="absolute inset-0 grid place-items-center px-6 text-center text-sm text-white/80">
              Video tidak dapat dimuat. Hubungi admin.
            </p>
          ) : sumber.kind === "file" ? (
            <video
              key={sumber.src}
              src={sumber.src}
              controls
              autoPlay
              playsInline
              controlsList="nodownload"
              onContextMenu={(e) => e.preventDefault()}
              className="absolute inset-0 h-full w-full bg-black"
            />
          ) : (
            <iframe
              key={m.url}
              src={embedUrl(sumber)}
              title={m.judul}
              allow="autoplay; encrypted-media; fullscreen; picture-in-picture"
              allowFullScreen
              className="absolute inset-0 h-full w-full"
            />
          )}
        </div>

        <div className="overflow-y-auto px-4 py-4 sm:px-5">
          {m.deskripsi && <p className="text-sm leading-6 text-white/75">{m.deskripsi}</p>}
          <div className={`flex items-center justify-between gap-2 ${m.deskripsi ? "mt-4" : ""}`}>
            <button
              type="button"
              disabled={sebelumnya === null}
              onClick={() => sebelumnya !== null && onPilih(sebelumnya)}
              className={`inline-flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/20 disabled:invisible ${FOCUS}`}
            >
              <ChevronLeft className="h-4 w-4" /> Sebelumnya
            </button>
            <button
              type="button"
              disabled={berikutnya === null}
              onClick={() => berikutnya !== null && onPilih(berikutnya)}
              className={`inline-flex items-center gap-1.5 rounded-md bg-[#0052A4] px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#00438a] disabled:invisible ${FOCUS}`}
            >
              Materi berikutnya <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

/* ---------------- Daftar materi ---------------- */

/**
 * Video materi tambahan (jumlah bebas) di bawah video pengarahan.
 * Semuanya terbuka sekaligus setelah video pengarahan selesai; bebas diputar ulang dan dipercepat.
 */
export default function VideoMateri({
  materi,
  terbuka,
  alasanTerkunci,
}: {
  materi: Materi[];
  /** true bila peserta sudah boleh memutar materi. */
  terbuka: boolean;
  /** Teks pada kartu saat terkunci. */
  alasanTerkunci: string;
}) {
  const daftar = useMemo(
    () => materi.map((m, i) => ({ m, no: i + 1 })).filter((x) => x.m.url),
    [materi],
  );
  const terbukaAwal = useRef(terbuka);
  const [aktif, setAktif] = useState<number | null>(null);
  const [dibuka, setDibuka] = useState<string[]>([]);

  useEffect(() => {
    try {
      setDibuka(JSON.parse(localStorage.getItem(KEY_DIBUKA) || "[]"));
    } catch {
      /* penyimpanan tidak tersedia */
    }
  }, []);

  if (daftar.length === 0) return null;

  function buka(i: number) {
    if (!terbuka) return;
    setAktif(i);
    const url = daftar[i].m.url;
    setDibuka((prev) => {
      if (prev.includes(url)) return prev;
      const next = [...prev, url];
      try {
        localStorage.setItem(KEY_DIBUKA, JSON.stringify(next));
      } catch {
        /* abaikan */
      }
      return next;
    });
  }

  const jumlahDibuka = daftar.filter((x) => dibuka.includes(x.m.url)).length;
  // Baru saja terbuka di sesi ini (video pengarahan barusan selesai).
  const baruTerbuka = terbuka && !terbukaAwal.current;

  return (
    <section id="materi-lanjutan" className="mt-8 scroll-mt-24" aria-labelledby="judul-materi">
      {baruTerbuka && (
        <p
          role="status"
          className="mb-3 flex items-start gap-2 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300"
        >
          <LockOpen className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            <b>Semua {daftar.length} video materi sudah terbuka.</b> Tonton dengan urutan bebas dan
            putar ulang kapan saja.
          </span>
        </p>
      )}
      <div className="mb-3 flex items-end justify-between gap-3">
        <div>
          <h3 id="judul-materi" className="text-base font-semibold text-slate-900 dark:text-slate-50">
            Materi lanjutan
          </h3>
          <p className="mt-0.5 text-sm text-slate-500 dark:text-slate-400">
            {terbuka
              ? "Perdalam pemahamanmu lewat video berikut."
              : "Terbuka setelah video pengarahan selesai ditonton."}
          </p>
        </div>
        <span className="shrink-0 rounded-md bg-slate-100 px-2.5 py-1 text-xs font-semibold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          {terbuka ? `${jumlahDibuka}/${daftar.length} dibuka` : `${daftar.length} video`}
        </span>
      </div>

      <ul className="grid gap-3 sm:grid-cols-2 sm:gap-4 lg:grid-cols-3">
        {daftar.map(({ m, no }, i) => {
          const sudah = dibuka.includes(m.url);
          return (
            <li key={`${no}-${m.url}`}>
              <button
                type="button"
                onClick={() => buka(i)}
                disabled={!terbuka}
                aria-label={terbuka ? `Putar materi ${no}: ${m.judul}` : `Materi ${no} terkunci`}
                className={`group flex h-full w-full gap-3 overflow-hidden rounded-md border border-slate-200 bg-white p-2.5 text-left transition-all dark:border-slate-700 dark:bg-slate-900 sm:flex-col sm:gap-0 sm:p-0 ${
                  terbuka
                    ? "hover:-translate-y-0.5 hover:border-[#0052A4]/40 hover:shadow-md dark:hover:border-sky-400/40"
                    : "cursor-not-allowed"
                } ${FOCUS}`}
              >
                <span className="relative block aspect-video w-36 shrink-0 overflow-hidden rounded bg-slate-900 sm:w-full sm:rounded-none">
                  <Thumbnail m={m} no={no} />
                  <span aria-hidden="true" className="absolute inset-0 bg-gradient-to-t from-slate-950/60 via-transparent to-transparent" />
                  <span className="absolute left-1.5 top-1.5 rounded bg-slate-950/70 px-1.5 py-0.5 text-[10px] font-semibold text-white sm:left-2 sm:top-2 sm:text-[11px]">
                    Materi {no}
                  </span>
                  {terbuka && sudah && (
                    <span className="absolute right-1.5 top-1.5 inline-flex items-center gap-1 rounded bg-emerald-500 px-1.5 py-0.5 text-[10px] font-semibold text-white sm:right-2 sm:top-2 sm:text-[11px]">
                      <Check className="h-3 w-3" strokeWidth={3} />
                      <span className="hidden sm:inline">Dibuka</span>
                    </span>
                  )}
                  <span className="absolute inset-0 grid place-items-center">
                    {terbuka ? (
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-white/90 text-slate-900 shadow-lg transition-transform group-hover:scale-110 sm:h-12 sm:w-12">
                        <Play className="ml-0.5 h-4 w-4 sm:h-5 sm:w-5" fill="currentColor" />
                      </span>
                    ) : (
                      <span className="grid h-9 w-9 place-items-center rounded-full bg-slate-950/60 text-white ring-1 ring-white/30 backdrop-blur-sm sm:h-11 sm:w-11">
                        <Lock className="h-4 w-4" />
                      </span>
                    )}
                  </span>
                </span>

                <span className="flex min-w-0 flex-1 flex-col py-0.5 sm:p-3.5">
                  <span
                    className={`line-clamp-2 text-sm font-semibold leading-5 ${
                      terbuka
                        ? "text-slate-900 group-hover:text-[#0052A4] dark:text-slate-50 dark:group-hover:text-sky-400"
                        : "text-slate-500 dark:text-slate-400"
                    }`}
                  >
                    {m.judul}
                  </span>
                  {m.deskripsi && (
                    <span className="mt-1 line-clamp-2 text-xs leading-5 text-slate-500 dark:text-slate-400">
                      {m.deskripsi}
                    </span>
                  )}
                  <span
                    className={`mt-auto inline-flex items-center gap-1 pt-2 text-xs font-medium ${
                      terbuka ? "text-[#0052A4] dark:text-sky-400" : "text-slate-400 dark:text-slate-500"
                    }`}
                  >
                    {terbuka ? (
                      <>
                        <PlayCircle className="h-3.5 w-3.5" /> {sudah ? "Tonton lagi" : "Tonton sekarang"}
                      </>
                    ) : (
                      <>
                        <Lock className="h-3.5 w-3.5" /> {alasanTerkunci}
                      </>
                    )}
                  </span>
                </span>
              </button>
            </li>
          );
        })}
      </ul>

      {aktif !== null && (
        <PemutarMateri daftar={daftar} index={aktif} onPilih={buka} onTutup={() => setAktif(null)} />
      )}
    </section>
  );
}
