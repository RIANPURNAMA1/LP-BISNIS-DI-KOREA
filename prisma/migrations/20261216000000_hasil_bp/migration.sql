-- Catatan hasil Business Presentation (diisi admin saat menandai peserta Hadir BP).
-- suhu_minat: cold | warm | hot. hasil_tags: JSON array keterangan cepat.
ALTER TABLE `jadwal_sesi`
    ADD COLUMN `suhu_minat` VARCHAR(10) NULL,
    ADD COLUMN `hasil_tags` JSON NULL,
    ADD COLUMN `hasil_catatan` TEXT NULL,
    ADD INDEX `jadwal_sesi_suhu_minat_idx`(`suhu_minat`);
