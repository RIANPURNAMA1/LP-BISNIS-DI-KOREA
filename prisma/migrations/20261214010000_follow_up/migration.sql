-- Follow up admin untuk peserta yang sudah bayar.
-- follow_up_status: '' = belum dihubungi | fu_1..3 | tidak_respon_1..3 | nomor_tidak_aktif | siap_bp
ALTER TABLE `pendaftaran`
    ADD COLUMN `follow_up_status` VARCHAR(30) NOT NULL DEFAULT '',
    ADD COLUMN `follow_up_catatan` VARCHAR(500) NULL,
    ADD COLUMN `follow_up_at` DATETIME(3) NULL,
    ADD INDEX `pendaftaran_follow_up_status_idx`(`follow_up_status`);

-- Riwayat follow up (setiap perubahan status / catatan).
CREATE TABLE `follow_up_log` (
    `id` INTEGER NOT NULL AUTO_INCREMENT,
    `pendaftaran_id` INTEGER NOT NULL,
    `status` VARCHAR(30) NOT NULL,
    `catatan` VARCHAR(500) NULL,
    `oleh` VARCHAR(100) NULL,
    `created_at` DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3),

    INDEX `follow_up_log_pendaftaran_id_idx`(`pendaftaran_id`),
    PRIMARY KEY (`id`),
    CONSTRAINT `follow_up_log_pendaftaran_id_fkey` FOREIGN KEY (`pendaftaran_id`) REFERENCES `pendaftaran`(`id`) ON DELETE CASCADE ON UPDATE CASCADE
) DEFAULT CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
