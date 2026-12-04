-- Kode unik nominal diperkecil menjadi 1–99 (disimpan 2 digit, mis. "07" -> Rp99.007).
-- Kode format lain (3 digit / KB-XXXXXX) dikosongkan; aplikasi membuat kode baru
-- saat peserta membuka halaman pembayaran. Riwayat di pembayaran_konsultasi tidak diubah.
UPDATE `pendaftaran` SET `kode_bayar` = NULL
  WHERE `kode_bayar` IS NOT NULL AND `kode_bayar` NOT REGEXP '^(0[1-9]|[1-9][0-9])$';
