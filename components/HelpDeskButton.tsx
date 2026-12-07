import type { HelpDeskKategori, HelpDeskPrioritas } from "@/lib/helpdesk";

type Props = {
  /** Kategori yang terpilih saat form terbuka. */
  kategori?: HelpDeskKategori;
  /** Bagian halaman. Kosongkan untuk diambil dari pembungkus terdekat ber-atribut data-helpdesk-bagian. */
  bagian?: string;
  judul?: string;
  prioritas?: HelpDeskPrioritas;
  /** "saya" = buka daftar tiket pengaju. */
  tab?: "baru" | "saya";
  className?: string;
  children: React.ReactNode;
};

/**
 * Tombol pembuka form Help Desk di bagian mana pun.
 * Tidak butuh JavaScript sendiri: widget membaca atribut data-helpdesk-*.
 * Tombol tersembunyi sampai widget mengizinkannya (Dashboard Help Desk → "Tombol di halaman"),
 * mis. hanya untuk admin yang login.
 */
export default function HelpDeskButton({ kategori, bagian, judul, prioritas, tab, className, children }: Props) {
  return (
    <button
      type="button"
      data-helpdesk={tab === "saya" ? "saya" : ""}
      data-helpdesk-kategori={kategori}
      data-helpdesk-bagian={bagian}
      data-helpdesk-judul={judul}
      data-helpdesk-prioritas={prioritas}
      className={className}
    >
      {children}
    </button>
  );
}
