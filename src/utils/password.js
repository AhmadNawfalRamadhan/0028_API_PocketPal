const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const env = require('../config/env');

// bcrypt hanya membaca 72 byte pertama. Password di-hash SHA-256 dulu (base64, 44 karakter)
// supaya password panjang tidak terpotong dan semua karakternya ikut dihitung.
const siapkan = (password) =>
  crypto.createHash('sha256').update(password, 'utf8').digest('base64');

const hashPassword = (password) => bcrypt.hash(siapkan(password), env.bcryptCost);
const cocokkan = (password, hash) => bcrypt.compare(siapkan(password), hash);

module.exports = { hashPassword, cocokkan };