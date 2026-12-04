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
    <div className="mb-4 rounded-md border border-slate-200 bg-white p-3 shadow-sm dark:border-slate-800 dark:bg-slate-900 sm:p-4">
      <div className="flex items-center gap-3">
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src="/icons/icon-192.png" alt="" className="h-11 w-11 shrink-0 rounded-md border border-slate-200 dark:border-slate-700" />
        <div className="min-w-0 flex-1">
          <p className="text-sm font-bold text-slate-900 dark:text-slate-50">Install di device kamu</p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Buka lebih cepat dari layar utama, tampil seperti aplikasi.
          </p>
        </div>
        <button
          type="button"
          onClick={pasang}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-md bg-[#0052A4] px-3 py-2 text-xs font-semibold text-white hover:bg-[#0A3D7A]"
        >
          <Download className="h-3.5 w-3.5" /> Install
        </button>
        <button
          type="button"
          onClick={tutup}
          aria-label="Tutup"
          className="shrink-0 rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-600 dark:hover:bg-slate-800"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
      {petunjuk && (
        <p className="mt-3 flex items-start gap-2 rounded-md bg-slate-50 p-3 text-xs leading-5 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
          <Share className="mt-0.5 h-4 w-4 shrink-0" />
          <span>
            Di Safari, ketuk tombol <b>Bagikan</b>, lalu pilih <b>Tambah ke Layar Utama</b>.
          </span>
        </p>
      )}
    </div>
  );
}
