-- Deskripsi permintaan kini berisi dokumen editor (JSON blok) tanpa batas panjang praktis.
ALTER TABLE `permintaan_fitur` MODIFY `deskripsi` LONGTEXT NOT NULL;
