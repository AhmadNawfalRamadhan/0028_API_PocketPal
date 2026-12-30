const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const { validateInt, validateText, collect } = require('../utils/validators');
const { MAKS_JUMLAH_ITEM } = require('../utils/konstanta');

const SYARAT = ['PET_LEVEL', 'ADOPT_COUNT', 'ACTIVITY_COUNT'];
const STATUS = ['LOCKED', 'CLAIMABLE', 'CLAIMED'];
const KOLOM = [
  'name', 'description', 'condition_type', 'condition_value',
  'reward_coins', 'reward_item_id', 'reward_item_qty', 'is_active'
];

// Parameter pertama = id pengguna (untuk status klaim), selanjutnya kondisi WHERE
const SELECT = `
  SELECT r.*, i.name AS reward_item_name, ur.claimed_at
  FROM rewards r
  LEFT JOIN items i ON i.id = r.reward_item_id
  LEFT JOIN user_rewards ur ON ur.reward_id = r.id AND ur.user_id = ?`;

function parseId(v) {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Progres pengguna untuk tiap jenis syarat (REQ-RWD-04)
async function ambilProgres(executor, userId) {
  const [rows] = await executor.query(
    `SELECT u.adopt_count, u.activity_count,
            (SELECT COALESCE(MAX(p.level), 0) FROM pets p WHERE p.user_id = u.id) AS pet_level
     FROM users u WHERE u.id = ?`,
    [userId]
  );
  if (!rows[0]) return null;
  return {
    PET_LEVEL: rows[0].pet_level,
    ADOPT_COUNT: rows[0].adopt_count,
    ACTIVITY_COUNT: rows[0].activity_count
  };
}

function publik(row, progres) {
  const nilai = progres ? progres[row.condition_type] : 0;
  const status = row.claimed_at ? 'CLAIMED' : nilai >= row.condition_value ? 'CLAIMABLE' : 'LOCKED';
  return {
    id: row.id,
    name: row.name,
    description: row.description,
    condition_type: row.condition_type,
    condition_value: row.condition_value,
    progress: status === 'CLAIMED' ? row.condition_value : Math.min(nilai, row.condition_value),
    reward_coins: row.reward_coins,
    reward_item_id: row.reward_item_id,
    reward_item_name: row.reward_item_name || null,
    reward_item_qty: row.reward_item_id ? row.reward_item_qty : 0,
    is_active: !!row.is_active,
    status,
    claimed_at: row.claimed_at || null
  };
}

async function ambilPublik(executor, id, userId) {
  const [rows] = await executor.query(`${SELECT} WHERE r.id = ?`, [userId, id]);
  if (!rows[0]) return null;
  return publik(rows[0], await ambilProgres(executor, userId));
}

// ---------- validasi sisi Admin
function validasiField(body, buat) {
  const ada = (k) => body[k] !== undefined;
  const pairs = [];
  if (buat || ada('name')) pairs.push(['name', validateText(body.name, { min: 1, max: 60, label: 'Nama' })]);
  if (ada('description')) pairs.push(['description', validateText(body.description, { max: 255, label: 'Deskripsi' })]);
  if (buat || ada('condition_type')) {
    pairs.push(['condition_type', SYARAT.includes(body.condition_type) ? null : 'Pilih PET_LEVEL, ADOPT_COUNT, atau ACTIVITY_COUNT']);
  }
  if (buat || ada('condition_value')) {
    pairs.push(['condition_value', validateInt(body.condition_value, { min: 1, max: 100000, label: 'Nilai syarat' })]);
  }
  if (ada('reward_coins')) pairs.push(['reward_coins', validateInt(body.reward_coins, { min: 0, max: 1000000, label: 'Hadiah koin' })]);
  if (ada('reward_item_id') && body.reward_item_id !== null) {
    pairs.push(['reward_item_id', Number.isInteger(body.reward_item_id) && body.reward_item_id > 0 ? null : 'Item tidak valid']);
  }
  if (ada('reward_item_qty')) pairs.push(['reward_item_qty', validateInt(body.reward_item_qty, { min: 0, max: 99, label: 'Jumlah item hadiah' })]);
  if (ada('is_active')) pairs.push(['is_active', typeof body.is_active === 'boolean' ? null : 'Harus true atau false']);
  return collect(pairs);
}

// Aturan gabungan pada nilai akhir: hadiah harus ada, dan item selalu berpasangan dengan jumlah
function validasiHadiah({ reward_coins, reward_item_id, reward_item_qty }) {
  const pairs = [];
  if (reward_item_id && reward_item_qty < 1) pairs.push(['reward_item_qty', 'Isi jumlah item hadiah (minimal 1)']);
  if (!reward_item_id && reward_item_qty > 0) pairs.push(['reward_item_id', 'Pilih item hadiah']);
  if (!(reward_coins > 0) && !reward_item_id) pairs.push(['reward_coins', 'Reward harus memberi koin atau item']);
  return collect(pairs);
}

function siapkan(body) {
  const out = {};
  for (const k of KOLOM) {
    if (body[k] === undefined) continue;
    out[k] = typeof body[k] === 'string' ? body[k].trim() : body[k];
  }
  if (out.reward_item_id === null && out.reward_item_qty === undefined) out.reward_item_qty = 0;
  if (out.is_active !== undefined) out.is_active = out.is_active ? 1 : 0;
  return out;
}

async function pastikanItemAda(executor, itemId) {
  if (!itemId) return;
  const [rows] = await executor.query('SELECT id FROM items WHERE id = ?', [itemId]);
  if (!rows[0]) {
    throw new HttpError(422, 'Data tidak valid', [{ field: 'reward_item_id', message: 'Item tidak ditemukan' }]);
  }
}

// GET /api/rewards?q=&status=   REQ-RWD-01, 02, 08
// Pengguna melihat reward aktif dan reward nonaktif yang pernah ia klaim.
// Admin dapat menambah include_inactive=true untuk melihat semuanya.
exports.list = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const status = req.query.status;
  const errors = collect([
    ['status', status === undefined || STATUS.includes(status) ? null : 'Pilih LOCKED, CLAIMABLE, atau CLAIMED']
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const semua = req.user.role === 'ADMIN' && req.query.include_inactive === 'true';
  const where = [];
  const nilai = [req.user.id];
  if (!semua) where.push('(r.is_active = 1 OR ur.id IS NOT NULL)');
  if (q) {
    where.push('r.name LIKE ?');
    nilai.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
  }
  const [rows] = await pool.query(
    `${SELECT} ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY r.id`,
    nilai
  );
  const progres = await ambilProgres(pool, req.user.id);
  if (!progres) throw new HttpError(401, 'Akun tidak ditemukan');

  let hasil = rows.map((r) => publik(r, progres));
  if (status !== undefined) hasil = hasil.filter((r) => r.status === status);
  ok(res, hasil);
});

// POST /api/rewards/:id/claim   REQ-RWD-03
exports.claim = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Kunci baris pengguna: klaim ganda bersamaan hanya satu yang lolos
    const [users] = await conn.query('SELECT coins FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    if (!users[0]) throw new HttpError(401, 'Akun tidak ditemukan');

    const [rows] = id ? await conn.query(`${SELECT} WHERE r.id = ?`, [req.user.id, id]) : [[]];
    const r = rows[0];
    if (!r) throw new HttpError(404, 'Reward tidak ditemukan');
    if (r.claimed_at) throw new HttpError(409, 'Reward sudah diklaim');
    if (!r.is_active) throw new HttpError(404, 'Reward tidak ditemukan');

    const progres = await ambilProgres(conn, req.user.id);
    const nilai = progres[r.condition_type];
    if (nilai < r.condition_value) {
      throw new HttpError(422, `Syarat belum terpenuhi (${nilai}/${r.condition_value})`);
    }

    try {
      await conn.query('INSERT INTO user_rewards (user_id, reward_id) VALUES (?, ?)', [req.user.id, r.id]);
    } catch (e) {
      if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Reward sudah diklaim');
      throw e;
    }

    if (r.reward_coins > 0) {
      await conn.query('UPDATE users SET coins = coins + ? WHERE id = ?', [r.reward_coins, req.user.id]);
    }

    let item = null;
    if (r.reward_item_id && r.reward_item_qty > 0) {
      // Melewati batas 999 tidak menggagalkan klaim; jumlah dipotong di batas
      await conn.query(
        `INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE quantity = LEAST(${MAKS_JUMLAH_ITEM}, quantity + VALUES(quantity)),
                                 updated_at = UTC_TIMESTAMP()`,
        [req.user.id, r.reward_item_id, r.reward_item_qty]
      );
      const [inv] = await conn.query(
        'SELECT quantity FROM inventory_items WHERE user_id = ? AND item_id = ?',
        [req.user.id, r.reward_item_id]
      );
      item = {
        item_id: r.reward_item_id,
        name: r.reward_item_name,
        quantity_added: r.reward_item_qty,
        quantity_in_inventory: inv[0].quantity
      };
    }

    const baru = await ambilPublik(conn, r.id, req.user.id);
    await conn.commit();
    ok(res, {
      reward: baru,
      coins_gained: r.reward_coins,
      coins: users[0].coins + r.reward_coins,
      item
    }, 'Reward diklaim', 201);
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

// POST /api/rewards   (Admin) REQ-RWD-05
exports.create = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const errors = validasiField(body, true);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const data = siapkan(body);
  const akhir = {
    reward_coins: data.reward_coins ?? 0,
    reward_item_id: data.reward_item_id ?? null,
    reward_item_qty: data.reward_item_qty ?? 0
  };
  const aturan = validasiHadiah(akhir);
  if (aturan.length) throw new HttpError(422, 'Data tidak valid', aturan);
  await pastikanItemAda(pool, akhir.reward_item_id);

  const kolom = Object.keys(data);
  try {
    const [hasil] = await pool.query(
      `INSERT INTO rewards (${kolom.join(', ')}) VALUES (${kolom.map(() => '?').join(', ')})`,
      kolom.map((k) => data[k])
    );
    ok(res, await ambilPublik(pool, hasil.insertId, req.user.id), 'Reward ditambahkan', 201);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Nama reward sudah dipakai');
    throw e;
  }
});

// PUT /api/rewards/:id   (Admin) REQ-RWD-06
exports.update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body || {};
  const [ada] = id ? await pool.query('SELECT * FROM rewards WHERE id = ?', [id]) : [[]];
  if (!ada[0]) throw new HttpError(404, 'Reward tidak ditemukan');

  const data = siapkan(body);
  const kolom = Object.keys(data);
  if (kolom.length === 0) throw new HttpError(422, 'Tidak ada data yang diubah');
  const errors = validasiField(body, false);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const gabung = { ...ada[0], ...data };
  const aturan = validasiHadiah(gabung);
  if (aturan.length) throw new HttpError(422, 'Data tidak valid', aturan);
  if (data.reward_item_id !== undefined) await pastikanItemAda(pool, data.reward_item_id);

  try {
    await pool.query(
      `UPDATE rewards SET ${kolom.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
      [...kolom.map((k) => data[k]), id]
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Nama reward sudah dipakai');
    throw e;
  }
  ok(res, await ambilPublik(pool, id, req.user.id), 'Reward diperbarui');
});

// DELETE /api/rewards/:id   (Admin) REQ-RWD-07
// Reward yang pernah diklaim hanya dinonaktifkan agar riwayat klaim tetap ada.
exports.remove = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const [ada] = id ? await pool.query('SELECT id FROM rewards WHERE id = ?', [id]) : [[]];
  if (!ada[0]) throw new HttpError(404, 'Reward tidak ditemukan');

  const nonaktifkan = async () => {
    await pool.query('UPDATE rewards SET is_active = 0 WHERE id = ?', [id]);
    ok(res, { mode: 'nonaktif' }, 'Reward sudah pernah diklaim, jadi dinonaktifkan');
  };

  const [[{ jumlah }]] = await pool.query('SELECT COUNT(*) AS jumlah FROM user_rewards WHERE reward_id = ?', [id]);
  if (jumlah > 0) return nonaktifkan();

  try {
    await pool.query('DELETE FROM rewards WHERE id = ?', [id]);
  } catch (e) {
    if (e.code === 'ER_ROW_IS_REFERENCED_2') return nonaktifkan();
    throw e;
  }
  ok(res, { mode: 'dihapus' }, 'Reward dihapus');
});