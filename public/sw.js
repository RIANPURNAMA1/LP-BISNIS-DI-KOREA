// Service worker minimal agar aplikasi bisa di-install (PWA). Tidak menyimpan cache:
// semua permintaan diteruskan ke jaringan supaya data peserta selalu terbaru.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));
self.addEventListener("fetch", () => {});
