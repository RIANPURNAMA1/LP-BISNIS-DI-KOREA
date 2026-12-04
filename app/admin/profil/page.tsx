"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useSession } from "next-auth/react";
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  Loader2,
  Mail,
  Save,
  ShieldCheck,
  User,
  type LucideIcon,
} from "lucide-react";

type Profile = {
  id: number;
  name: string;
  email: string;
};

type Message = {
  type: "success" | "error";
  text: string;
};

type Tab = "profil" | "password";

const inputCls =
  "h-10 w-full rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0052A4] focus:outline-none focus:ring-2 focus:ring-[#0052A4]/20";
const primaryCls =
  "inline-flex h-9 items-center justify-center gap-2 rounded-lg bg-[#0052A4] px-4 text-xs font-semibold text-white transition-colors hover:bg-[#00438a] disabled:cursor-not-allowed disabled:opacity-60";

function FieldLabel({
  htmlFor,
  icon: Icon,
  children,
}: {
  htmlFor: string;
  icon: LucideIcon;
  children: React.ReactNode;
}) {
  return (
    <label htmlFor={htmlFor} className="mb-1 flex items-center gap-1.5 text-xs font-semibold text-slate-600">
      <Icon className="h-3.5 w-3.5 text-slate-400" />
      {children}
    </label>
  );
}

export default function AdminProfile() {
  const router = useRouter();
  const { update } = useSession();

  const [profile, setProfile] = useState<Profile | null>(null);
  const [tab, setTab] = useState<Tab>("profil");
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState("");

  // Form informasi akun
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMessage, setProfileMessage] = useState<Message | null>(null);

  // Form password
  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPasswords, setShowPasswords] = useState(false);
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordMessage, setPasswordMessage] = useState<Message | null>(null);

  useEffect(() => {
    let active = true;

    fetch("/api/admin/profile")
      .then((res) => {
        if (res.status === 401) {
          router.replace("/admin/login");
          throw new Error("Sesi berakhir. Silakan login kembali.");
        }
        if (!res.ok) throw new Error("Gagal memuat data profil.");
        return res.json();
      })
      .then((json: { success: boolean; data: Profile }) => {
        if (!active) return;
        setProfile(json.data);
        setName(json.data.name);
        setEmail(json.data.email);
      })
      .catch((err) => {
        if (active) {
          setLoadError(
            err instanceof Error ? err.message : "Gagal memuat data profil."
          );
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [router]);

  async function handleProfileSubmit(e: React.FormEvent) {
    e.preventDefault();
    setProfileMessage(null);

    const trimmedName = name.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedEmail) {
      setProfileMessage({
        type: "error",
        text: "Nama dan email wajib diisi.",
      });
      return;
    }

    setSavingProfile(true);
    try {
      const res = await fetch("/api/admin/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: trimmedName, email: trimmedEmail }),
      });
      const json = await res.json().catch(() => ({}));

      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal menyimpan perubahan.");
      }

      setProfile((prev) =>
        prev ? { ...prev, name: trimmedName, email: trimmedEmail } : prev
      );
      setName(trimmedName);
      setEmail(trimmedEmail);

      // Perbarui sesi agar nama/email di navbar langsung berubah.
      // Kalau gagal, data di database tetap tersimpan dan sesi akan
      // tersinkron otomatis saat login berikutnya.
      try {
        await update({ name: trimmedName, email: trimmedEmail });
      } catch {
        // abaikan kegagalan refresh sesi
      }

      setProfileMessage({
        type: "success",
        text: "Informasi akun berhasil diperbarui.",
      });
    } catch (err) {
      setProfileMessage({
        type: "error",
        text:
          err instanceof Error ? err.message : "Gagal menyimpan perubahan.",
      });
    } finally {
      setSavingProfile(false);
    }
  }

  async function handlePasswordSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPasswordMessage(null);

    if (!currentPassword) {
      setPasswordMessage({
        type: "error",
        text: "Password lama wajib diisi.",
      });
      return;
    }
    if (newPassword.length < 6) {
      setPasswordMessage({
        type: "error",
        text: "Password baru minimal 6 karakter.",
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordMessage({
        type: "error",
        text: "Konfirmasi password tidak cocok.",
      });
      return;
    }

    setSavingPassword(true);
    try {
      const res = await fetch("/api/admin/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      const json = await res.json().catch(() => ({}));

      if (res.status === 401) {
        router.replace("/admin/login");
        return;
      }
      if (!res.ok || !json.success) {
        throw new Error(json.error || "Gagal mengubah password.");
      }

      setCurrentPassword("");
      setNewPassword("");
      setConfirmPassword("");
      setPasswordMessage({
        type: "success",
        text: "Password berhasil diubah. Gunakan password baru saat login berikutnya.",
      });
    } catch (err) {
      setPasswordMessage({
        type: "error",
        text: err instanceof Error ? err.message : "Gagal mengubah password.",
      });
    } finally {
      setSavingPassword(false);
    }
  }

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="text-center">
          <Loader2 className="mx-auto h-8 w-8 animate-spin text-[#0052A4]" />
          <p className="mt-3 text-sm text-slate-500">Memuat profil...</p>
        </div>
      </div>
    );
  }

  if (loadError || !profile) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <div className="rounded-xl border border-red-200 bg-red-50 px-8 py-6 text-center">
          <AlertCircle className="mx-auto mb-2 h-6 w-6 text-red-500" />
          <p className="text-sm font-medium text-red-700">
            {loadError || "Gagal memuat data profil."}
          </p>
          <button
            onClick={() => window.location.reload()}
            className="mt-3 text-sm font-medium text-red-600 underline hover:text-red-800"
          >
            Coba lagi
          </button>
        </div>
      </div>
    );
  }

  const initial = (profile.name || profile.email || "A")
    .charAt(0)
    .toUpperCase();

  // Pesan hasil aksi untuk tab yang sedang dibuka, ditampilkan sebagai banner di atas.
  const pesan = tab === "profil" ? profileMessage : passwordMessage;
  const tutupPesan = () => (tab === "profil" ? setProfileMessage(null) : setPasswordMessage(null));

  return (
    <div className="mx-auto max-w-3xl space-y-4">
      {/* Header + ringkasan akun */}
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-[#0052A4] text-base font-bold text-white">
          {initial}
        </span>
        <div className="min-w-0">
          <h2 className="text-base font-bold text-slate-900">Profil Admin</h2>
          <p className="truncate text-sm text-slate-500">
            {profile.name} · {profile.email}
          </p>
        </div>
      </div>

      {pesan && (
        <div
          role={pesan.type === "success" ? "status" : "alert"}
          className={`sticky top-2 z-30 flex items-start gap-2 rounded-lg px-3.5 py-2.5 text-sm font-medium shadow-sm ring-1 ${
            pesan.type === "success"
              ? "bg-emerald-50 text-emerald-800 ring-emerald-200"
              : "bg-red-50 text-red-700 ring-red-200"
          }`}
        >
          {pesan.type === "success" ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          )}
          <span className="flex-1">{pesan.text}</span>
          <button
            type="button"
            onClick={tutupPesan}
            className="shrink-0 text-xs font-semibold opacity-60 hover:opacity-100"
          >
            Tutup
          </button>
        </div>
      )}

      {/* Tab */}
      <div role="tablist" aria-label="Pengaturan profil" className="flex gap-1 rounded-xl bg-slate-100 p-1">
        {(
          [
            ["profil", User, "Informasi akun"],
            ["password", ShieldCheck, "Ubah password"],
          ] as [Tab, LucideIcon, string][]
        ).map(([key, Icon, label]) => {
          const aktif = tab === key;
          return (
            <button
              key={key}
              type="button"
              role="tab"
              aria-selected={aktif}
              onClick={() => setTab(key)}
              className={`flex flex-1 items-center justify-center gap-2 rounded-lg px-3 py-2 text-sm font-semibold transition-colors ${
                aktif ? "bg-white text-[#0052A4] shadow-sm" : "text-slate-500 hover:text-slate-800"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          );
        })}
      </div>

      {/* Informasi Akun */}
      {tab === "profil" && (
        <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">Informasi akun</h3>
            <p className="mt-0.5 text-xs text-slate-500">Nama dan email yang dipakai untuk login admin.</p>
          </div>

          <form onSubmit={handleProfileSubmit} className="space-y-4 p-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="name" icon={User}>
                  Nama
                </FieldLabel>
                <input
                  id="name"
                  type="text"
                  autoComplete="name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Nama admin"
                  required
                  className={inputCls}
                />
              </div>

              <div>
                <FieldLabel htmlFor="email" icon={Mail}>
                  Email
                </FieldLabel>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="admin@example.com"
                  required
                  className={inputCls}
                />
                <p className="mt-1 text-[11px] text-slate-500">Gunakan email baru ini untuk login berikutnya.</p>
              </div>
            </div>

            <div className="flex justify-end">
              <button type="submit" disabled={savingProfile} className={primaryCls}>
                {savingProfile ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
                {savingProfile ? "Menyimpan..." : "Simpan perubahan"}
              </button>
            </div>
          </form>
        </section>
      )}

      {/* Ubah Password */}
      {tab === "password" && (
        <section className="rounded-xl bg-white shadow-sm ring-1 ring-slate-200/70">
          <div className="border-b border-slate-100 px-4 py-3">
            <h3 className="text-sm font-bold text-slate-900">Ubah password</h3>
            <p className="mt-0.5 text-xs text-slate-500">Minimal 6 karakter. Password lama wajib diisi.</p>
          </div>

          <form onSubmit={handlePasswordSubmit} className="space-y-4 p-4">
            <div>
              <FieldLabel htmlFor="currentPassword" icon={KeyRound}>
                Password lama
              </FieldLabel>
              <input
                id="currentPassword"
                type={showPasswords ? "text" : "password"}
                autoComplete="current-password"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Masukkan password lama"
                required
                className={`${inputCls} sm:max-w-sm`}
              />
            </div>

            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <FieldLabel htmlFor="newPassword" icon={KeyRound}>
                  Password baru
                </FieldLabel>
                <input
                  id="newPassword"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="Minimal 6 karakter"
                  minLength={6}
                  required
                  className={inputCls}
                />
              </div>

              <div>
                <FieldLabel htmlFor="confirmPassword" icon={KeyRound}>
                  Konfirmasi password baru
                </FieldLabel>
                <input
                  id="confirmPassword"
                  type={showPasswords ? "text" : "password"}
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Ulangi password baru"
                  minLength={6}
                  required
                  className={inputCls}
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3">
              <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-medium text-slate-600">
                <input
                  type="checkbox"
                  checked={showPasswords}
                  onChange={(e) => setShowPasswords(e.target.checked)}
                  className="h-4 w-4 rounded border-slate-300 text-[#0052A4] focus:ring-[#0052A4]/20"
                />
                {showPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                Tampilkan password
              </label>

              <button type="submit" disabled={savingPassword} className={primaryCls}>
                {savingPassword ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <KeyRound className="h-3.5 w-3.5" />}
                {savingPassword ? "Menyimpan..." : "Ubah password"}
              </button>
            </div>
          </form>
        </section>
      )}
    </div>
  );
}
