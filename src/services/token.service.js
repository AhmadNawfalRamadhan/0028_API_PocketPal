const crypto = require('crypto');
const jwt = require('jsonwebtoken');
const pool = require('../config/db');
const env = require('../config/env');
const { HttpError } = require('../utils/httpError');

const sha256 = (teks) => crypto.createHash('sha256').update(teks).digest('hex');

function buatAccessToken(user) {
  // Klaim: sub, role, iat, exp
  return jwt.sign({ role: user.role }, env.jwtSecret, {
    algorithm: 'HS256',
    subject: String(user.id),
    expiresIn: env.accessTtl
  });
}

async function buatRefreshToken(executor, userId, familyId) {
  const mentah = crypto.randomBytes(48).toString('hex');
  await executor.query(
    `INSERT INTO refresh_tokens (user_id, family_id, token_hash, expires_at)
     VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(), INTERVAL ? DAY))`,
    [userId, familyId, sha256(mentah), env.refreshTtlDays]
  );
  return mentah;
}

/** Login baru = sesi baru = family baru. */
async function terbitkanPasangan(user) {
  const familyId = crypto.randomBytes(16).toString('hex');
  return {
    access_token: buatAccessToken(user),
    refresh_token: await buatRefreshToken(pool, user.id, familyId)
  };
}

/** Tukar refresh token dengan pasangan baru. Token lama dicabut, family tetap sama. */
async function rotasi(tokenMentah) {
  const hash = sha256(tokenMentah);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [rows] = await conn.query(
      `SELECT id, user_id, family_id, revoked, (expires_at < UTC_TIMESTAMP()) AS kedaluwarsa
       FROM refresh_tokens WHERE token_hash = ? FOR UPDATE`,
      [hash]
    );
    const baris = rows[0];
    if (!baris) throw new HttpError(401, 'Refresh token tidak valid');

    if (baris.revoked) {
      // Token lama dipakai lagi: kemungkinan dicuri -> cabut seluruh sesi ini (bukan sesi lain)
      await conn.query('UPDATE refresh_tokens SET revoked = 1 WHERE family_id = ?', [baris.family_id]);
      await conn.commit();
      throw new HttpError(401, 'Refresh token tidak valid');
    }
    if (baris.kedaluwarsa) throw new HttpError(401, 'Sesi berakhir, silakan masuk kembali');

    // Peran diambil ulang dari database, jadi perubahan peran masuk ke token baru
    const [users] = await conn.query(
      'SELECT id, username, email, role, coins FROM users WHERE id = ?',
      [baris.user_id]
    );
    if (!users[0]) throw new HttpError(401, 'Akun tidak ditemukan');

    await conn.query('UPDATE refresh_tokens SET revoked = 1 WHERE id = ?', [baris.id]);
    const baru = await buatRefreshToken(conn, users[0].id, baris.family_id);
    await conn.commit();

    return { access_token: buatAccessToken(users[0]), refresh_token: baru };
  } catch (e) {
    try { await conn.rollback(); } catch (_) { /* sudah commit */ }
    throw e;
  } finally {
    conn.release();
  }
}

/**
 * Logout: cabut seluruh sesi (family) milik token ini. Walaupun token yang dikirim aplikasi
 * sudah diputar sebelumnya, token penggantinya ikut tercabut.
 */
async function cabut(tokenMentah, userId) {
  const [rows] = await pool.query(
    'SELECT family_id FROM refresh_tokens WHERE token_hash = ? AND user_id = ?',
    [sha256(tokenMentah), userId]
  );
  if (rows[0]) {
    await pool.query(
      'UPDATE refresh_tokens SET revoked = 1 WHERE family_id = ? AND user_id = ?',
      [rows[0].family_id, userId]
    );
  }
}

async function cabutSemua(userId) {
  await pool.query('UPDATE refresh_tokens SET revoked = 1 WHERE user_id = ?', [userId]);
}

module.exports = { terbitkanPasangan, rotasi, cabut, cabutSemua };