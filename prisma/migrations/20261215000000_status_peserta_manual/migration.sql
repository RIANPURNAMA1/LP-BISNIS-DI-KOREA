-- Status peserta manual: admin bisa menimpa status otomatis.
-- status_manual: '' / NULL = otomatis | key status bawaan (leads, join, ...) | 'k<id>' = status kustom.
ALTER TABLE `pendaftaran`
    ADD COLUMN `status_manual` VARCHAR(40) NULL,
    ADD COLUMN `status_manual_at` DATETIME(3) NULL,
    ADD INDEX `pendaftaran_status_manual_idx`(`status_manual`);

-- Kategori status peserta tambahan buatan admin (status bawaan tetap di kode & terkunci).
CREATE TABLE `status_peserta_kustom` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `label` VARCHAR(50) NOT NULL,
    `warna` VARCHAR(20) NOT NULL DEFAULT 'slate',
    `urutan` INTEGER NOT NULL DEFAULT 0,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    PRIMARY KEY (`id`)
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
