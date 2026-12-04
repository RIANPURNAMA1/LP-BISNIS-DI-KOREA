import type { Metadata } from "next";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import localFont from "next/font/local";
import { requirePeserta } from "@/lib/guard";

// Font ruang member (Switzer, Fontshare, lisensi gratis). Hanya dipakai di /peserta.
const switzer = localFont({
  src: [
    { path: "../fonts/Switzer-400.woff2", weight: "400", style: "normal" },
    { path: "../fonts/Switzer-500.woff2", weight: "500", style: "normal" },
    { path: "../fonts/Switzer-600.woff2", weight: "600", style: "normal" },
    { path: "../fonts/Switzer-700.woff2", weight: "700", style: "normal" },
    { path: "../fonts/Switzer-800.woff2", weight: "800", style: "normal" },
  ],
  display: "swap",
  fallback: ["system-ui", "sans-serif"],
});

export const metadata: Metadata = {
  title: "Halaman Peserta",
  robots: { index: false, follow: false, nocache: true },
};

export default async function PesertaLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  // Middleware hanya mengecek role. Peserta yang belum membayar boleh masuk ke
  // ruang member untuk melihat kartu aktivasi; kontennya tetap dikunci di page.
  const peserta = await requirePeserta();
  if (!peserta) redirect("/login");

  // Tema default terang; pilihan peserta disimpan di cookie agar server
  // langsung merender kelas yang benar (tanpa kedip saat dimuat).
  const gelap = cookies().get("peserta-tema")?.value === "dark";

  return (
    // Varian `dark:` Tailwind hanya berlaku untuk turunan dari `.dark`, bukan elemen
    // itu sendiri; karena itu latar dipasang di div dalam, bukan di #peserta-root.
    <div id="peserta-root" className={gelap ? "dark" : ""}>
      <div className={`${switzer.className} min-h-screen bg-slate-50 text-slate-900 transition-colors dark:bg-[#09090B] dark:text-slate-100 dark:[color-scheme:dark]`}>
        {children}
      </div>
    </div>
  );
}
