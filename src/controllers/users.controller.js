const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const {
  validateUsername, validateEmail, validatePassword, collect
} = require('../utils/validators');
const { hashPassword, cocokkan } = require('../utils/password');
const tokenService = require('../services/token.service');
const userService = require('../services/user.service');

function pesanDuplikat(e) {
  return String(e.sqlMessage).includes('uq_users_email')
    ? 'Email sudah terdaftar'
    : 'Username sudah dipakai';
}

// GET /api/users/me
exports.me = asyncHandler(async (req, res) => {
  const user = await userService.findPublicById(req.user.id);
  // 401 (bukan 404) agar aplikasi mencoba refresh lalu logout bila akun sudah dihapus
  if (!user) throw new HttpError(401, 'Akun tidak ditemukan');
  ok(res, user);
});

// PUT /api/users/me  (REQ-PRF-02)
exports.updateMe = asyncHandler(async (req, res) => {
  const { username, email } = req.body || {};
  if (username === undefined && email === undefined) {
    throw new HttpError(422, 'Tidak ada data yang diubah');
  }
  const errors = collect([
    ['username', username === undefined ? null : validateUsername(username)],
    ['email', email === undefined ? null : validateEmail(email)]
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const sets = [];
  const nilai = [];
  if (username !== undefined) { sets.push('username = ?'); nilai.push(username.trim()); }
  if (email !== undefined) { sets.push('email = ?'); nilai.push(email.trim().toLowerCase()); }

  try {
    await pool.query(`UPDATE users SET ${sets.join(', ')} WHERE id = ?`, [...nilai, req.user.id]);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, pesanDuplikat(e));
    throw e;
  }
  ok(res, await userService.findPublicById(req.user.id), 'Profil diperbarui');
});

// PUT /api/users/me/password  (REQ-PRF-03)
exports.changePassword = asyncHandler(async (req, res) => {
  const { old_password, new_password } = req.body || {};
  const errors = collect([
    ['old_password', typeof old_password === 'string' && old_password ? null : 'Wajib diisi'],
    ['new_password', validatePassword(new_password)]
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const [rows] = await pool.query('SELECT password_hash FROM users WHERE id = ?', [req.user.id]);
  if (!rows[0]) throw new HttpError(401, 'Akun tidak ditemukan');
  if (!(await cocokkan(old_password, rows[0].password_hash))) {
    throw new HttpError(422, 'Data tidak valid', [
      { field: 'old_password', message: 'Password lama salah' }
    ]);
  }

  const hash = await hashPassword(new_password);
  await pool.query('UPDATE users SET password_hash = ? WHERE id = ?', [hash, req.user.id]);
  await tokenService.cabutSemua(req.user.id);
  ok(res, null, 'Password diubah. Silakan masuk kembali.');
});

// DELETE /api/users/me  (REQ-PRF-04)
exports.deleteMe = asyncHandler(async (req, res) => {
  // REQ-AUTHZ-08: Admin tidak boleh menghapus akunnya sendiri
  if (req.user.role === 'ADMIN') {
    throw new HttpError(403, 'Akun Admin tidak dapat dihapus sendiri');
  }
  await pool.query('DELETE FROM users WHERE id = ?', [req.user.id]); // data terkait ikut terhapus (CASCADE)
  ok(res, null, 'Akun dihapus');
});

// GET /api/users?q=&page=&limit=   (Admin)
exports.list = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const where = [];
  const nilai = [];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    where.push('(username LIKE ? OR email LIKE ?)');
    nilai.push(like, like);
  }
  const [rows] = await pool.query(
    `SELECT id, username, email, role, coins, created_at FROM users
     ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY id LIMIT ? OFFSET ?`,
    [...nilai, limit, (page - 1) * limit]
  );
  ok(res, rows.map(userService.publicUser));
});

// PUT /api/users/:id/role   (Admin)
exports.setRole = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  const { role } = req.body || {};
  if (!Number.isInteger(id)) throw new HttpError(404, 'Pengguna tidak ditemukan');
  if (!['USER', 'ADMIN'].includes(role)) {
    throw new HttpError(422, 'Data tidak valid', [{ field: 'role', message: 'Harus USER atau ADMIN' }]);
  }
  if (id === req.user.id) {
    throw new HttpError(403, 'Anda tidak dapat mengubah peran akun sendiri'); // REQ-AUTHZ-08
  }
  const ada = await userService.findPublicById(id);
  if (!ada) throw new HttpError(404, 'Pengguna tidak ditemukan');

  await pool.query('UPDATE users SET role = ? WHERE id = ?', [role, id]);
  // Aplikasi membaca peran hanya saat login. Cabut semua sesi pengguna itu supaya
  // aplikasinya kembali ke Login dan membaca peran baru.
  await tokenService.cabutSemua(id);
  ok(res, await userService.findPublicById(id), 'Peran diubah. Pengguna perlu masuk kembali.');
});

// DELETE /api/users/:id   (Admin)
exports.remove = asyncHandler(async (req, res) => {
  const id = parseInt(req.params.id, 10);
  if (!Number.isInteger(id)) throw new HttpError(404, 'Pengguna tidak ditemukan');
  if (id === req.user.id) throw new HttpError(403, 'Anda tidak dapat menghapus akun sendiri');

  const [hasil] = await pool.query('DELETE FROM users WHERE id = ?', [id]);
  if (hasil.affectedRows === 0) throw new HttpError(404, 'Pengguna tidak ditemukan');
  ok(res, null, 'Pengguna dihapus');
});