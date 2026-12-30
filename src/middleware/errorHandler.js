const { HttpError } = require('../utils/httpError');

const LABEL_FIELD = {
  username: 'Username',
  email: 'Email',
  password: 'Password',
  confirm_password: 'Konfirmasi password',
  old_password: 'Password lama',
  new_password: 'Password baru',
  identifier: 'Email atau username',
  role: 'Peran',
  name: 'Nama',
  description: 'Deskripsi',
  species_id: 'Spesies',
  adopt_price: 'Harga adopsi',
  base_hunger: 'Kenyang awal',
  base_happiness: 'Bahagia awal',
  base_cleanliness: 'Bersih awal',
  base_energy: 'Energi awal',
  image_url: 'Gambar',
  sort: 'Pengurutan',
  order: 'Urutan',
  category: 'Kategori',
  price: 'Harga',
  effect_hunger: 'Efek kenyang',
  effect_happiness: 'Efek bahagia',
  effect_cleanliness: 'Efek bersih',
  effect_energy: 'Efek energi',
  is_active: 'Status aktif',
  item_id: 'Item',
  quantity: 'Jumlah',
  type: 'Aktivitas',
  minutes: 'Durasi',
  note: 'Catatan',
  from: 'Dari tanggal',
  to: 'Sampai tanggal',
  condition_type: 'Jenis syarat',
  condition_value: 'Nilai syarat',
  reward_coins: 'Hadiah koin',
  reward_item_id: 'Hadiah item',
  reward_item_qty: 'Jumlah item hadiah',
  status: 'Status'
};

// Aplikasi hanya menampilkan field "message", jadi rincian per field digabung ke sana
function ringkas(errors) {
  return errors
    .map((e) => (e.field ? `${LABEL_FIELD[e.field] || e.field}: ${e.message}` : e.message))
    .join('\n');
}

function notFound(req, res) {
  res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan' });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  if (err instanceof HttpError) {
    const body = { success: false, message: err.message };
    if (err.errors && err.errors.length) {
      body.errors = err.errors;
      body.message = ringkas(err.errors);
    }
    return res.status(err.status).json(body);
  }
  if (err.type === 'entity.parse.failed') {
    return res.status(400).json({ success: false, message: 'Format JSON tidak valid' });
  }
  if (err.type === 'entity.too.large') {
    return res.status(413).json({ success: false, message: 'Data terlalu besar' });
  }
  // Hanya pesan yang dicatat; token dan password tidak pernah masuk log (NFR-SEC-06)
  console.error('Error tak terduga:', err.message);
  res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
}

module.exports = { notFound, errorHandler };