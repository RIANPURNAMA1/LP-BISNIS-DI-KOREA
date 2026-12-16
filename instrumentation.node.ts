// Memulihkan koneksi WhatsApp otomatis jika sebelumnya sudah pernah scan QR.
import { ensureWaWatchdog, hasSavedSession, startWhatsApp } from "@/lib/whatsapp";
import { mulaiPengingatBayar } from "@/lib/pengingat-bayar";
import { mulaiPenyapuScreening } from "@/lib/ai-screening";
import { mulaiSapuFunnel } from "@/lib/funnel";

if (hasSavedSession()) {
  void startWhatsApp();
}

// Error tak tertangkap dari library WhatsApp cukup dicatat, jangan sampai mematikan server.
process.on("unhandledRejection", (reason) => {
  console.error("[unhandledRejection]", reason);
});

// Jaga koneksi tetap hidup: sambung ulang otomatis jika terputus.
ensureWaWatchdog();

// Pengingat otomatis (sekali) saat batas bayar 24 jam peserta habis.
mulaiPengingatBayar();

// Screening AI untuk bukti bayar yang masih menunggu dan belum pernah diperiksa.
mulaiPenyapuScreening();

// Data mentah funnel link member KAT SM disimpan 90 hari, lalu dihapus otomatis.
mulaiSapuFunnel();
