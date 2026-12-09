-- Atribusi affiliate KAT SM: kode affiliate (?ref=), visitor id (?vid=), dan sumber (?utm_source=) saat daftar.
ALTER TABLE `pendaftaran`
    ADD COLUMN `katsm_ref` VARCHAR(20) NULL,
    ADD COLUMN `katsm_vid` VARCHAR(64) NULL,
    ADD COLUMN `katsm_source` VARCHAR(100) NULL;
CREATE INDEX `pendaftaran_katsm_ref_idx` ON `pendaftaran`(`katsm_ref`);
