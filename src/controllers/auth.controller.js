const bcrypt = require('bcryptjs');
const pool = require('../config/db');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const {
  validateUsername, validateEmail, validatePassword, collect
} = require('../utils/validators');
const { hashPassword, cocokkan } = require('../utils/password');
const bruteForce = require('../utils/bruteForce');
const tokenService = require('../services/token.service');
const userService = require('../services/user.service');
const starterPack = require('../services/starterPack.service');

// Hash palsu: perbandingan tetap dijalankan walau akun tidak ada,
// supaya waktu respons tidak membocorkan apakah akun terdaftar
const HASH_PALSU = bcrypt.hashSync('hash-palsu-pocketpal', env.bcryptCost);

// POST /api/auth/register
exports.register = asyncHandler(async (req, res) => {
  const { username, email, password, confirm_password } = req.body || {};

  const errors = collect([
    ['username', validateUsername(username)],
    ['email', validateEmail(email)],
    ['password', validatePassword(password)],
    ['confirm_password', password === confirm_password ? null : 'Konfirmasi password tidak sama']
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const hash = await hashPassword(password);

  const conn = await pool.getConnection();
  let userId;
  try {
    await conn.beginTransaction();
    try {
      const [hasil] = await conn.query(
        'INSERT INTO users (username, email, password_hash) VALUES (?, ?, ?)',
        [username.trim(), email.trim().toLowerCase(), hash]
      );
      userId = hasil.insertId;
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') {
        const dupEmail = String(e.sqlMessage).includes('uq_users_email');
        throw new HttpError(409, dupEmail ? 'Email sudah terdaftar' : 'Username sudah dipakai');
      }
      throw e;
    }
    await starterPack.berikan(conn, userId); // REQ-SHOP-10
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }

  ok(res, await userService.findPublicById(userId), 'Pendaftaran berhasil', 201);
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { identifier, password } = req.body || {};
  if (typeof identifier !== 'string' || typeof password !== 'string' || !identifier.trim() || !password) {
    throw new HttpError(422, 'Data tidak valid', [
      { field: 'identifier', message: 'Wajib diisi' },
      { field: 'password', message: 'Wajib diisi' }
    ]);
  }

  const id = identifier.trim();
  const kunci = `${req.ip}|${id.toLowerCase()}`;
  const tunggu = bruteForce.cek(kunci);
  if (tunggu) {
    res.set('Retry-After', String(tunggu));
    throw new HttpError(429, 'Terlalu banyak percobaan login. Coba lagi beberapa menit lagi.');
  }

  const [rows] = await pool.query(
    `SELECT id, username, email, role, coins, created_at, password_hash
     FROM users WHERE email = ? OR username = ? LIMIT 1`,
    [id.toLowerCase(), id]
  );
  const user = rows[0];
  const cocok = await cocokkan(password, user ? user.password_hash : HASH_PALSU);

  if (!user || !cocok) {
    bruteForce.gagal(kunci);
    throw new HttpError(401, 'Kredensial salah'); // generik (REQ-AUTH-03)
  }
  bruteForce.bersihkan(kunci);

  const token = await tokenService.terbitkanPasangan(user);
  ok(res, { ...token, user: userService.publicUser(user) }, 'Login berhasil');
});

// POST /api/auth/refresh
exports.refresh = asyncHandler(async (req, res) => {
  const { refresh_token } = req.body || {};
  if (typeof refresh_token !== 'string' || !refresh_token) {
    throw new HttpError(401, 'Refresh token tidak valid');
  }
  ok(res, await tokenService.rotasi(refresh_token), 'Token diperbarui');
});

// POST /api/auth/logout (butuh access token)
exports.logout = asyncHandler(async (req, res) => {
  const { refresh_token } = req.body || {};
  if (typeof refresh_token === 'string' && refresh_token) {
    await tokenService.cabut(refresh_token, req.user.id);
  }
  ok(res, null, 'Berhasil keluar');
});