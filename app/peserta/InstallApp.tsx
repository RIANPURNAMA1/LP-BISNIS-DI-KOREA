"use client";

import { useEffect, useState } from "react";
import { Download, Share, X } from "lucide-react";

type InstallEvent = Event & {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

const KUNCI = "peserta-install-ditutup";

/** Banner ajakan memasang web ini sebagai aplikasi di perangkat (PWA). */
export default function InstallApp() {
  const [event, setEvent] = useState<InstallEvent | null>(null);
  const [ios, setIos] = useState(false);
  const [tampil, setTampil] = useState(false);
  const [petunjuk, setPetunjuk] = useState(false);

  useEffect(() => {
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => {});
    }
    const standalone =
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true;
    if (standalone || localStorage.getItem(KUNCI)) return;

    const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
    if (isIos) {
      setIos(true);
      setTampil(true);
    }
    const onPrompt = (e: Event) => {
      e.preventDefault();
      setEvent(e as InstallEvent);
      setTampil(true);
    };
    const onInstalled = () => setTampil(false);
    window.addEventListener("beforeinstallprompt", onPrompt);
    window.addEventListener("appinstalled", onInstalled);
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt);
      window.removeEventListener("appinstalled", onInstalled);
    };
  }, []);

  if (!tampil) return null;

  async function pasang() {
    if (event) {
      await event.prompt();
      const { outcome } = await event.userChoice;
      if (outcome === "accepted") setTampil(false);
      setEvent(null);
    } else if (ios) {
      setPetunjuk((v) => !v);
    }
  }

  function tutup() {
    localStorage.setItem(KUNCI, "1");
    setTampil(false);
  }

  return (
    <div className="relative rounded-3xl bg-white p-4 shadow-[0_8px_30px_-16px_rgba(12,35,66,0.25)] ring-1 ring-slate-200/60 dark:bg-slate-900 dark:ring-slate-800 lg:rounded-md lg:p-5 lg:shadow-sm lg:ring-slate-200 dark:lg:ring-slate-700">
      <button
        type="button"
        onClick={tutup}
        aria-label="Tutup"
        className="absolute right-2.5 top-2.5 grid h-7 w-7 place-items-center rounded-full text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800 dark:hover:text-slate-200 lg:rounded-md"
      >
        <X className="h-4 w-4" />
      </button>
      <div className="flex items-start gap-3 pr-7">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src="/icons/icon-192.png"
          alt=""
          className="h-12 w-12 shrink-0 rounded-2xl border border-slate-200 bg-white object-cover dark:border-slate-700 lg:rounded-md"
        />
        <div className="min-w-0">
          <p className="text-sm font-bold text-slate-900 dark:text-slate-50">Install di device kamu</p>
          <p className="mt-0.5 text-xs leading-5 text-slate-500 dark:text-slate-400">
            Buka lebih cepat dari layar utama dan tampil seperti aplikasi.
          </p>
        </div>
      </div>
      <button
        type="button"
        onClick={pasang}
        className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0052A4] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#00438a] active:scale-[0.99] lg:rounded-md"
      >
        <Download className="h-4 w-4" /> Install aplikasi
      </button>
      {petunjuk && (
        <p className="mt-3 flex items-start gap-2 rounded-2xl bg-slate-50 p-3 text-xs leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300 lg:rounded-md">
          <Share className="mt-0.5 h-4 w-4 shrink-0 text-[#0052A4] dark:text-sky-400" />
          <span>
            Di Safari, ketuk tombol <b>Bagikan</b>, lalu pilih <b>Tambah ke Layar Utama</b>.
          </span>
        </p>
      )}
    </div>
  );
}
