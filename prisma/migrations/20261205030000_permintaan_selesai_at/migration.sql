-- Waktu permintaan diselesaikan developer. Data lama yang sudah selesai memakai waktu pembaruan terakhir.
ALTER TABLE `permintaan_fitur` ADD COLUMN `selesai_at` DATETIME(3) NULL;
UPDATE `permintaan_fitur` SET `selesai_at` = `updated_at` WHERE `status` = 'selesai';
