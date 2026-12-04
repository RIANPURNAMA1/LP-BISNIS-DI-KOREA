-- Pendidikan terakhir pendaftar (SD, SMP, SMA/SMK, D3, S1, S2, S3). Data lama dibiarkan kosong.
ALTER TABLE `pendaftaran` ADD COLUMN `pendidikan` VARCHAR(30) NOT NULL DEFAULT '';
