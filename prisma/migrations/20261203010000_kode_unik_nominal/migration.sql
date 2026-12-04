-- Kode unik berpindah dari teks berita transfer (KB-XXXXXX) ke 3 digit nominal (mis. 011 -> Rp99.011).
-- Kode lama dikosongkan; aplikasi membuat kode baru saat peserta membuka halaman pembayaran.
-- Tidak unik di database: keunikan dijaga di aplikasi hanya di antara peserta yang belum aktif.
ALTER TABLE `pendaftaran` DROP INDEX `pendaftaran_kode_bayar_key`;

UPDATE `pendaftaran` SET `kode_bayar` = NULL
  WHERE `kode_bayar` IS NOT NULL AND `kode_bayar` NOT REGEXP '^[0-9]{3}$';
