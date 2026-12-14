"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { signOut, useSession } from "next-auth/react";
import { SessionProvider } from "next-auth/react";
import {
  LayoutDashboard,
  ClipboardList,
  CreditCard,
  CalendarDays,
  ClipboardCheck,
  PhoneCall,
  Globe,
  LogOut,
  BellRing,
  Mail,
  Video,
  Settings,
  UserCircle2,
  BookOpen,
  Ticket,
  Eye,
  ChevronDown,
  Search,
  Menu,
  X,
  Lock,
  Construction,
  type LucideIcon,
} from "lucide-react";
import { FITUR_TERKUNCI, PopupPengembangan, fiturTerkunci } from "@/components/FiturTerkunci";

const NAV_ITEMS: { href: string; label: string; icon: LucideIcon }[] = [
  { href: "/admin", label: "Dashboard", icon: LayoutDashboard },
  { href: "/admin/pendaftaran", label: "Data Pendaftar", icon: ClipboardList },
  { href: "/admin/follow-up", label: "Follow Up", icon: PhoneCall },
  { href: "/admin/pembayaran", label: "Pembayaran", icon: CreditCard },
  { href: "/admin/kupon", label: "Kupon", icon: Ticket },
  { href: "/admin/jadwal", label: "Business Presentation", icon: CalendarDays },
  { href: "/admin/absensi", label: "Absensi BP", icon: ClipboardCheck },
  { href: "/admin/video", label: "Kelola Video", icon: Video },
  { href: "/admin/video-tracking", label: "Tracking Video", icon: Eye },
  { href: "/admin/pengaturan", label: "Pengaturan", icon: Settings },
  { href: "/admin/notifikasi", label: "Notifikasi WA", icon: BellRing },
  { href: "/admin/email", label: "Notifikasi Email", icon: Mail },
  { href: "/admin/profil", label: "Profil", icon: UserCircle2 },
  { href: "/admin/dokumentasi", label: "Dokumentasi Fitur", icon: BookOpen },
];

/** Tooltip di sebelah kanan ikon; fixed supaya tidak terpotong area scroll sidebar. */
function Tip({ label, children }: { label: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ top: number; left: number } | null>(null);

  function show() {
    const r = ref.current?.getBoundingClientRect();
    if (r) setPos({ top: r.top + r.height / 2, left: r.right + 12 });
  }

  return (
    <div
      ref={ref}
      onMouseEnter={show}
      onMouseLeave={() => setPos(null)}
      onFocus={show}
      onBlur={() => setPos(null)}
    >
      {children}
      {pos && (
        <span
          role="tooltip"
          className="tip-in pointer-events-none fixed z-[60] hidden md:block whitespace-nowrap rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-medium text-white shadow-lg"
          style={{ top: pos.top, left: pos.left }}
        >
          <span className="absolute -left-1 top-1/2 h-2 w-2 -translate-y-1/2 rotate-45 rounded-[2px] bg-slate-900" />
          {label}
        </span>
      )}
    </div>
  );
}

function Sidebar({ open, onClose }: { open: boolean; onClose: () => void }) {
  const pathname = usePathname();
  const [pembayaranMenunggu, setPembayaranMenunggu] = useState(0);
  const [belumDihubungi, setBelumDihubungi] = useState(0);
  const [popupTerkunci, setPopupTerkunci] = useState<string | null>(null);

  // Badge jumlah pembayaran masuk yang belum diverifikasi.
  useEffect(() => {
    let aktif = true;
    async function muat() {
      try {
        const [res, resFu] = await Promise.all([
          fetch("/api/admin/pembayaran/count", { cache: "no-store" }),
          fetch("/api/admin/follow-up/count", { cache: "no-store" }),
        ]);
        if (res.ok) {
          const json = (await res.json()) as { success?: boolean; count?: number };
          if (aktif && json.success) setPembayaranMenunggu(json.count ?? 0);
        }
        // Badge peserta sudah bayar yang belum dihubungi.
        if (resFu.ok) {
          const json = (await resFu.json()) as { success?: boolean; count?: number };
          if (aktif && json.success) setBelumDihubungi(json.count ?? 0);
        }
      } catch {
        // Biarkan badge tetap 0 bila gagal memuat.
      }
    }
    void muat();
    const timer = window.setInterval(muat, 30_000);
    window.addEventListener("focus", muat);
    window.addEventListener("pembayaran:berubah", muat);
    window.addEventListener("follow-up:berubah", muat);
    return () => {
      aktif = false;
      window.clearInterval(timer);
      window.removeEventListener("focus", muat);
      window.removeEventListener("pembayaran:berubah", muat);
      window.removeEventListener("follow-up:berubah", muat);
    };
  }, [pathname]);

  const itemBase =
    "group relative flex h-11 items-center gap-3 rounded-xl text-sm font-medium transition-colors";
  const itemPad = "px-3 md:justify-center md:px-0";

  return (
    <aside
      className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-200 md:z-40 md:w-[68px] md:translate-x-0 ${
        open ? "translate-x-0" : "-translate-x-[110%]"
      }`}
    >
      {/* Logo */}
      <div
        className="flex h-16 shrink-0 items-center justify-between px-4 md:justify-center md:px-0"
      >
        <Tip label="Admin Panel">
        <Link href="/admin" aria-label="Admin Panel" className="flex min-w-0 items-center gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center overflow-hidden rounded-md bg-[#0052A4]">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src="/logo/3.webp"
              alt="Indonesia Korea Business Project"
              className="h-9 w-9 object-contain"
            />
          </span>
          {(
            <span className="min-w-0 leading-tight md:hidden">
              <span className="block truncate text-sm font-bold text-gray-900">Admin Panel</span>
              <span className="block truncate text-[11px] text-gray-500">
                Indonesia-Korea Business
              </span>
            </span>
          )}
        </Link>
        </Tip>
        <button
          onClick={onClose}
          aria-label="Tutup menu"
          className="grid h-9 w-9 place-items-center rounded-full text-slate-500 hover:bg-slate-100 md:hidden"
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Menu */}
      <nav className="flex-1 space-y-1 overflow-y-auto overflow-x-hidden p-2">
        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-gray-400 md:hidden">
          Menu
        </p>
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive =
            pathname === item.href ||
            (item.href !== "/admin" && pathname.startsWith(item.href + "/"));
          const badge =
            item.href === "/admin/pembayaran"
              ? pembayaranMenunggu
              : item.href === "/admin/follow-up"
                ? belumDihubungi
                : 0;
          const keteranganBadge =
            item.href === "/admin/follow-up" ? "belum dihubungi" : "menunggu verifikasi";
          const tipLabel =
            badge > 0 ? `${item.label} — ${badge} ${keteranganBadge}` : item.label;
          const terkunci = FITUR_TERKUNCI[item.href];
          if (terkunci) {
            return (
              <Tip key={item.href} label={`${item.label} — tahap pengembangan`}>
                <button
                  type="button"
                  onClick={() => setPopupTerkunci(terkunci)}
                  aria-label={`${item.label} (terkunci, tahap pengembangan)`}
                  className={`${itemBase} ${itemPad} w-full text-slate-300 hover:bg-slate-50 hover:text-slate-400`}
                >
                  <Icon className="h-[19px] w-[19px] shrink-0" />
                  <span className="truncate md:hidden">{item.label}</span>
                  <span className="absolute right-3 top-1/2 grid h-5 w-5 -translate-y-1/2 place-items-center rounded-full bg-slate-100 text-slate-500 ring-1 ring-white md:right-1 md:top-1 md:h-4 md:w-4 md:translate-y-0">
                    <Lock className="h-2.5 w-2.5" />
                  </span>
                </button>
              </Tip>
            );
          }
          return (
            <Tip key={item.href} label={tipLabel}>
              <Link
                href={item.href}
                aria-label={
                  badge > 0
                    ? `${item.label}, ${badge} ${keteranganBadge}`
                    : item.label
                }
                className={`${itemBase} ${itemPad} ${
                  isActive
                    ? "bg-[#0052A4]/10 text-[#0052A4]"
                    : "text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                }`}
              >
                {isActive && (
                  <span className="absolute -left-2 top-2 h-7 w-1 rounded-r bg-[#0052A4]" />
                )}
                <Icon className="h-[19px] w-[19px] shrink-0" />
                <span className="truncate md:hidden">{item.label}</span>
                {badge > 0 && (
                  <span className="absolute right-3 top-1/2 grid h-5 min-w-5 -translate-y-1/2 place-items-center rounded-full bg-rose-500 px-1 text-[10px] font-bold leading-none text-white shadow-sm md:right-0.5 md:top-0.5 md:h-4 md:min-w-4 md:translate-y-0">
                    {badge > 99 ? "99+" : badge}
                  </span>
                )}
              </Link>
            </Tip>
          );
        })}
      </nav>

      {popupTerkunci && <PopupPengembangan nama={popupTerkunci} onClose={() => setPopupTerkunci(null)} />}
    </aside>
  );
}

function Header({ onMenu }: { onMenu: () => void }) {
  const pathname = usePathname();
  const router = useRouter();
  const { data: session } = useSession();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  const name = session?.user?.name || session?.user?.email || "Administrator";
  const email = session?.user?.email || "";
  const initial = name.trim().charAt(0).toUpperCase() || "A";

  useEffect(() => {
    function onClick(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setOpen(false);
    }
    document.addEventListener("mousedown", onClick);
    return () => document.removeEventListener("mousedown", onClick);
  }, []);

  useEffect(() => setOpen(false), [pathname]);

  function onSearch(e: React.FormEvent) {
    e.preventDefault();
    const q = query.trim();
    router.push(q ? `/admin/pendaftaran?q=${encodeURIComponent(q)}` : "/admin/pendaftaran");
  }

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-slate-200 bg-white px-3 sm:gap-4 sm:px-6">
      <button
        onClick={onMenu}
        aria-label="Buka menu"
        className="-ml-1 grid h-10 w-10 shrink-0 place-items-center rounded-full text-slate-600 hover:bg-slate-100 md:hidden"
      >
        <Menu className="h-5 w-5" />
      </button>
      <form onSubmit={onSearch} className="relative ml-auto w-full min-w-0 max-w-xs">
        <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
        <input
          type="text"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Cari pendaftar..."
          className="h-10 w-full rounded-full border border-slate-200 bg-white pl-10 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0052A4] focus:outline-none focus:ring-2 focus:ring-[#0052A4]/20"
        />
      </form>

      <div ref={menuRef} className="relative shrink-0">
        <button
          onClick={() => setOpen((o) => !o)}
          className="flex items-center gap-2 rounded-full py-1 pl-1 pr-2 transition-colors hover:bg-slate-100"
          aria-haspopup="menu"
          aria-expanded={open}
        >
          <span className="grid h-8 w-8 place-items-center rounded-full bg-[#0052A4] text-sm font-semibold text-white">
            {initial}
          </span>
          <span className="hidden max-w-[140px] truncate text-sm font-medium text-gray-700 md:block">
            {name}
          </span>
          <ChevronDown className="h-4 w-4 text-gray-400" />
        </button>

        {open && (
          <div
            role="menu"
            className="absolute right-0 mt-2 w-60 overflow-hidden rounded-xl border border-slate-200 bg-white shadow-lg"
          >
            <div className="border-b border-gray-200 px-4 py-3">
              <p className="truncate text-sm font-semibold text-gray-900">{name}</p>
              {email && email !== name && (
                <p className="truncate text-xs text-gray-500">{email}</p>
              )}
              <p className="mt-0.5 text-[11px] text-gray-400">Administrator</p>
            </div>
            <div className="p-1">
              <Link
                href="/admin/profil"
                className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                <UserCircle2 className="h-4 w-4" /> Profil
              </Link>
              <Link
                href="/"
                className="flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100"
              >
                <Globe className="h-4 w-4" /> Website
              </Link>
              <button
                onClick={() => signOut({ callbackUrl: "/admin/login" })}
                className="flex w-full items-center gap-2 px-3 py-2 text-sm text-red-600 hover:bg-red-50"
              >
                <LogOut className="h-4 w-4" /> Logout
              </button>
            </div>
          </div>
        )}
      </div>
    </header>
  );
}

export default function AdminShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  // Desktop: sidebar ikon kecil tetap. Mobile: tersembunyi, dibuka lewat tombol burger.
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);

  // Jangan tampilkan layout admin di halaman login
  if (pathname === "/admin/login") {
    return <>{children}</>;
  }

  const fullWidth = true;
  const terkunci = fiturTerkunci(pathname);

  return (
    <SessionProvider>
      <div className="min-h-screen bg-[#EEF1F8]">
        {menuOpen && (
          <div
            className="fixed inset-0 z-40 bg-slate-900/40 md:hidden"
            onClick={() => setMenuOpen(false)}
          />
        )}
        <Sidebar open={menuOpen} onClose={() => setMenuOpen(false)} />
        <div className="min-w-0 overflow-x-hidden md:pl-[68px]">
          <Header onMenu={() => setMenuOpen(true)} />
          <main
            className={
              fullWidth
                ? "mt-4 w-full px-3 pb-6 sm:px-4"
                : "mx-auto mt-6 max-w-7xl px-4 pb-8 sm:px-6 lg:px-8"
            }
          >
            {terkunci ? <HalamanTerkunci nama={terkunci} /> : children}
          </main>
        </div>
      </div>
    </SessionProvider>
  );
}

/** Pengganti isi halaman fitur yang masih terkunci (dibuka langsung lewat URL). */
function HalamanTerkunci({ nama }: { nama: string }) {
  const router = useRouter();
  const [popup, setPopup] = useState(true);
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center rounded-2xl bg-white px-6 py-16 text-center ring-1 ring-slate-200/60">
      <span className="grid h-14 w-14 place-items-center rounded-full bg-amber-50 text-amber-600">
        <Construction className="h-7 w-7" />
      </span>
      <h1 className="mt-4 text-lg font-bold text-slate-900">{nama} masih terkunci</h1>
      <p className="mt-1 max-w-md text-sm text-slate-500">Fitur ini sedang dalam tahap pengembangan dan belum bisa digunakan.</p>
      <Link
        href="/admin"
        className="mt-5 inline-flex h-10 items-center rounded-xl bg-[#0052A4] px-5 text-sm font-semibold text-white hover:bg-[#004080]"
      >
        Kembali ke Dashboard
      </Link>
      {popup && (
        <PopupPengembangan
          nama={nama}
          labelTombol="Kembali ke Dashboard"
          onClose={() => {
            setPopup(false);
            router.push("/admin");
          }}
        />
      )}
    </div>
  );
}
