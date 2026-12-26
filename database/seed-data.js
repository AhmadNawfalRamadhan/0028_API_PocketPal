// Data awal (REQ-SPC-06: >= 4 spesies, REQ-SHOP-09: >= 12 item, REQ-RWD-10: >= 6 reward)
// Nilai harga dan efek masih awal (ISS-01), nanti diseimbangkan saat uji coba.

const species = [
  { name: 'Kucing',  description: 'Lincah, manja, dan suka tidur siang.',   adopt_price: 50, hunger: 80, happiness: 75, cleanliness: 85, energy: 70 },
  { name: 'Anjing',  description: 'Setia, aktif, dan suka diajak bermain.', adopt_price: 60, hunger: 75, happiness: 85, cleanliness: 70, energy: 90 },
  { name: 'Kelinci', description: 'Pemalu, lembut, dan gemar makan sayur.', adopt_price: 40, hunger: 85, happiness: 70, cleanliness: 80, energy: 75 },
  { name: 'Hamster', description: 'Mungil, rajin berlari di roda putar.',   adopt_price: 30, hunger: 70, happiness: 75, cleanliness: 75, energy: 95 }
];

// [name, category, price, description, hunger, happiness, cleanliness, energy]
const items = [
  ['Roti',            'FOOD',    10, 'Camilan sederhana yang mengenyangkan.',        20,  0,  0,   0],
  ['Daging Kering',   'FOOD',    25, 'Makanan bergizi, hewan jadi lebih senang.',    40,  5,  0,   0],
  ['Susu Hangat',     'FOOD',    15, 'Mengenyangkan dan menambah sedikit energi.',   15,  0,  0,   5],
  ['Bola Karet',      'TOY',     15, 'Bola kecil untuk dikejar.',                     0, 15,  0,   0],
  ['Tali Tarik',      'TOY',     20, 'Seru dimainkan, tapi agak melelahkan.',         0, 20,  0,  -5],
  ['Boneka Mini',     'TOY',     30, 'Teman bermain yang empuk.',                     0, 30,  0,   0],
  ['Sabun',           'HYGIENE', 10, 'Sabun lembut untuk mandi.',                     0,  0, 25,   0],
  ['Sampo Hewan',     'HYGIENE', 20, 'Bulu jadi bersih dan wangi.',                   0,  0, 45,   0],
  ['Handuk Lembut',   'HYGIENE', 15, 'Mengeringkan dan membuat nyaman.',              0,  5, 15,   0],
  ['Vitamin Energi',  'SPECIAL', 35, 'Mengembalikan tenaga dengan cepat.',            0,  0,  0,  40],
  ['Permen Bahagia',  'SPECIAL', 30, 'Camilan manis yang membuat ceria.',             5, 25,  0,   0],
  ['Paket Spa',       'SPECIAL', 60, 'Perawatan lengkap untuk hewan kesayangan.',     0, 20, 50,  10]
];

// [name, description, condition_type, condition_value, coins, itemName|null, itemQty]
const rewards = [
  ['Pemilik Baru',      'Adopsi hewan pertamamu.',              'ADOPT_COUNT',    1,  20, null,             0],
  ['Kolektor Hewan',    'Adopsi 3 hewan.',                      'ADOPT_COUNT',    3,  50, null,             0],
  ['Penyayang Hewan',   'Lakukan 10 aktivitas perawatan.',      'ACTIVITY_COUNT', 10, 30, 'Roti',           2],
  ['Perawat Handal',    'Lakukan 50 aktivitas perawatan.',      'ACTIVITY_COUNT', 50, 100, 'Vitamin Energi', 1],
  ['Naik Level!',       'Capai level 2 pada salah satu hewan.', 'PET_LEVEL',      2,  25, 'Sabun',          2],
  ['Level Lima',        'Capai level 5 pada salah satu hewan.', 'PET_LEVEL',      5, 100, 'Paket Spa',      1]
];

module.exports = { species, items, rewards };