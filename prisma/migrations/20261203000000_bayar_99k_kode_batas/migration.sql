-- Aktivasi Rp99.000, kode unik transaksi, dan batas bayar 24 jam.
ALTER TABLE `pendaftaran`
  ADD COLUMN `kode_bayar` VARCHAR(20) NULL,
  ADD COLUMN `batas_bayar_at` DATETIME(3) NULL,
  ADD COLUMN `pengingat_bayar_at` DATETIME(3) NULL,
  ADD UNIQUE INDEX `pendaftaran_kode_bayar_key`(`kode_bayar`);

ALTER TABLE `pembayaran_konsultasi`
  ADD COLUMN `kode_bayar` VARCHAR(20) NULL,
  MODIFY `jumlah` INTEGER NOT NULL DEFAULT 99000;
