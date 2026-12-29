const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const { validateInt, validateText, validateUrlOpsional, collect } = require('../utils/validators');

const KATEGORI = ['FOOD', 'TOY', 'HYGIENE', 'SPECIAL'];
const EFEK = ['effect_hunger', 'effect_happiness', 'effect_cleanliness', 'effect_energy'];
const LABEL_EFEK = {
  effect_hunger: 'Efek kenyang', effect_happiness: 'Efek bahagia',
  effect_cleanliness: 'Efek bersih', effect_energy: 'Efek energi'
};
const KOLOM = ['name', 'category', 'price', 'description', ...EFEK, 'image_url', 'is_active'];
const URUTAN = { name: 'name', price: 'price' };

function parseId(v) {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : null;
}

const publik = (row) => ({ ...row, is_active: !!row.is_active });

function validasi(body, buat) {
  const ada = (k) => body[k] !== undefined;
  const pairs = [];
  if (buat || ada('name')) pairs.push(['name', validateText(body.name, { min: 1, max: 60, label: 'Nama' })]);
  if (buat || ada('category')) {
    pairs.push(['category', KATEGORI.includes(body.category) ? null : 'Pilih FOOD, TOY, HYGIENE, atau SPECIAL']);
  }
  if (buat || ada('price')) pairs.push(['price', validateInt(body.price, { min: 0, max: 1000000, label: 'Harga' })]);
  if (ada('description')) pairs.push(['description', validateText(body.description, { max: 255, label: 'Deskripsi' })]);
  for (const k of EFEK) {
    if (ada(k)) pairs.push([k, validateInt(body[k], { min: -100, max: 100, label: LABEL_EFEK[k] })]);
  }
  if (ada('image_url')) pairs.push(['image_url', validateUrlOpsional(body.image_url, 'Gambar')]);
  if (ada('is_active')) pairs.push(['is_active', typeof body.is_active === 'boolean' ? null : 'Harus true atau false']);
  return collect(pairs);
}

// Hanya kolom yang diizinkan yang diteruskan ke SQL
function siapkan(body) {
  const out = {};
  for (const k of KOLOM) {
    if (body[k] === undefined) continue;
    out[k] = typeof body[k] === 'string' ? body[k].trim() : body[k];
  }
  if (out.image_url === '') out.image_url = null;
  if (out.is_active !== undefined) out.is_active = out.is_active ? 1 : 0;
  return out;
}

async function ambil(id) {
  const [rows] = await pool.query('SELECT * FROM items WHERE id = ?', [id]);
  return rows[0] || null;
}

// GET /api/items?q=&category=&sort=&order=   REQ-SHOP-01, 02, 07
// Admin dapat menambah include_inactive=true untuk melihat item nonaktif juga.
exports.list = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const sort = req.query.sort === undefined ? 'name' : String(req.query.sort);
  const arah = req.query.order === undefined ? 'ASC' : String(req.query.order).toUpperCase();

  const errors = collect([
    ['sort', URUTAN[sort] ? null : 'Pilih name atau price'],
    ['order', arah === 'ASC' || arah === 'DESC' ? null : 'Pilih asc atau desc'],
    ['category', req.query.category === undefined || KATEGORI.includes(req.query.category)
      ? null : 'Pilih FOOD, TOY, HYGIENE, atau SPECIAL']
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const semua = req.user.role === 'ADMIN' && req.query.include_inactive === 'true';
  const where = semua ? [] : ['is_active = 1'];
  const nilai = [];
  if (q) {
    where.push('name LIKE ?');
    nilai.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
  }
  if (req.query.category !== undefined) {
    where.push('category = ?');
    nilai.push(req.query.category);
  }

  // Kolom dan arah berasal dari daftar putih di atas, bukan dari input mentah
  const [rows] = await pool.query(
    `SELECT * FROM items ${where.length ? 'WHERE ' + where.join(' AND ') : ''}
     ORDER BY ${URUTAN[sort]} ${arah}, id ASC`,
    nilai
  );
  ok(res, rows.map(publik));
});

// GET /api/items/:id
exports.detail = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const row = id && (await ambil(id));
  if (!row || (!row.is_active && req.user.role !== 'ADMIN')) throw new HttpError(404, 'Item tidak ditemukan');
  ok(res, publik(row));
});

// POST /api/items   (Admin) REQ-SHOP-04
exports.create = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const errors = validasi(body, true);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const data = siapkan(body);
  const kolom = Object.keys(data);
  try {
    const [hasil] = await pool.query(
      `INSERT INTO items (${kolom.join(', ')}) VALUES (${kolom.map(() => '?').join(', ')})`,
      kolom.map((k) => data[k])
    );
    ok(res, publik(await ambil(hasil.insertId)), 'Item ditambahkan', 201);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Nama item sudah dipakai');
    throw e;
  }
});

// PUT /api/items/:id   (Admin) REQ-SHOP-05
exports.update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body || {};
  if (!id || !(await ambil(id))) throw new HttpError(404, 'Item tidak ditemukan');

  const data = siapkan(body);
  const kolom = Object.keys(data);
  if (kolom.length === 0) throw new HttpError(422, 'Tidak ada data yang diubah');
  const errors = validasi(body, false);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  try {
    await pool.query(
      `UPDATE items SET ${kolom.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
      [...kolom.map((k) => data[k]), id]
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Nama item sudah dipakai');
    throw e;
  }
  ok(res, publik(await ambil(id)), 'Item diperbarui');
});

// DELETE /api/items/:id   (Admin) REQ-SHOP-06
// Item yang masih dirujuk inventory, jurnal, atau reward hanya dinonaktifkan (soft delete).
exports.remove = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id || !(await ambil(id))) throw new HttpError(404, 'Item tidak ditemukan');

  const nonaktifkan = async () => {
    await pool.query('UPDATE items SET is_active = 0 WHERE id = ?', [id]);
    ok(res, { mode: 'nonaktif' }, 'Item masih dipakai, jadi dinonaktifkan (tidak tampil di toko)');
  };

  const [[ref]] = await pool.query(
    `SELECT (SELECT COUNT(*) FROM inventory_items WHERE item_id = ?) AS inv,
            (SELECT COUNT(*) FROM activities WHERE item_id = ?) AS act,
            (SELECT COUNT(*) FROM rewards WHERE reward_item_id = ?) AS rwd`,
    [id, id, id]
  );
  if (ref.inv + ref.act + ref.rwd > 0) return nonaktifkan();

  try {
    await pool.query('DELETE FROM items WHERE id = ?', [id]);
  } catch (e) {
    if (e.code === 'ER_ROW_IS_REFERENCED_2') return nonaktifkan();
    throw e;
  }
  ok(res, { mode: 'dihapus' }, 'Item dihapus');
});