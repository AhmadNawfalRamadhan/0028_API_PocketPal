const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const { validateInt, validateText, validateUrlOpsional, collect } = require('../utils/validators');

const KOLOM = [
  'name', 'description', 'adopt_price',
  'base_hunger', 'base_happiness', 'base_cleanliness', 'base_energy', 'image_url'
];
const STAT = ['base_hunger', 'base_happiness', 'base_cleanliness', 'base_energy'];
const LABEL_STAT = {
  base_hunger: 'Kenyang awal', base_happiness: 'Bahagia awal',
  base_cleanliness: 'Bersih awal', base_energy: 'Energi awal'
};

function parseId(v) {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : null;
}

function validasi(body, buat) {
  const ada = (k) => body[k] !== undefined;
  const pairs = [];
  if (buat || ada('name')) pairs.push(['name', validateText(body.name, { min: 1, max: 40, label: 'Nama' })]);
  if (ada('description')) pairs.push(['description', validateText(body.description, { max: 255, label: 'Deskripsi' })]);
  if (ada('adopt_price')) pairs.push(['adopt_price', validateInt(body.adopt_price, { min: 0, max: 1000000, label: 'Harga adopsi' })]);
  for (const k of STAT) {
    if (ada(k)) pairs.push([k, validateInt(body[k], { min: 0, max: 100, label: LABEL_STAT[k] })]);
  }
  if (ada('image_url')) pairs.push(['image_url', validateUrlOpsional(body.image_url, 'Gambar')]);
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
  return out;
}

async function ambil(id) {
  const [rows] = await pool.query('SELECT * FROM species WHERE id = ?', [id]);
  return rows[0] || null;
}

// GET /api/species?q=     (semua peran) REQ-SPC-01, 05
exports.list = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const where = [];
  const nilai = [];
  if (q) {
    where.push('name LIKE ?');
    nilai.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
  }
  const [rows] = await pool.query(
    `SELECT * FROM species ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY name`,
    nilai
  );
  ok(res, rows);
});

// GET /api/species/:id
exports.detail = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const row = id && (await ambil(id));
  if (!row) throw new HttpError(404, 'Spesies tidak ditemukan');
  ok(res, row);
});

// POST /api/species   (Admin) REQ-SPC-02
exports.create = asyncHandler(async (req, res) => {
  const body = req.body || {};
  const errors = validasi(body, true);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const data = siapkan(body);
  const kolom = Object.keys(data);
  try {
    const [hasil] = await pool.query(
      `INSERT INTO species (${kolom.join(', ')}) VALUES (${kolom.map(() => '?').join(', ')})`,
      kolom.map((k) => data[k])
    );
    ok(res, await ambil(hasil.insertId), 'Spesies ditambahkan', 201);
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Nama spesies sudah dipakai');
    throw e;
  }
});

// PUT /api/species/:id   (Admin) REQ-SPC-03
exports.update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const body = req.body || {};
  if (!id || !(await ambil(id))) throw new HttpError(404, 'Spesies tidak ditemukan');

  const data = siapkan(body);
  const kolom = Object.keys(data);
  if (kolom.length === 0) throw new HttpError(422, 'Tidak ada data yang diubah');
  const errors = validasi(body, false);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  try {
    await pool.query(
      `UPDATE species SET ${kolom.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
      [...kolom.map((k) => data[k]), id]
    );
  } catch (e) {
    if (e.code === 'ER_DUP_ENTRY') throw new HttpError(409, 'Nama spesies sudah dipakai');
    throw e;
  }
  ok(res, await ambil(id), 'Spesies diperbarui');
});

// DELETE /api/species/:id   (Admin) REQ-SPC-04
exports.remove = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  if (!id || !(await ambil(id))) throw new HttpError(404, 'Spesies tidak ditemukan');

  const [[{ jumlah }]] = await pool.query('SELECT COUNT(*) AS jumlah FROM pets WHERE species_id = ?', [id]);
  if (jumlah > 0) {
    throw new HttpError(409, `Spesies masih dipakai oleh ${jumlah} hewan dan tidak dapat dihapus`);
  }
  try {
    await pool.query('DELETE FROM species WHERE id = ?', [id]);
  } catch (e) {
    if (e.code === 'ER_ROW_IS_REFERENCED_2') {
      throw new HttpError(409, 'Spesies masih dipakai dan tidak dapat dihapus');
    }
    throw e;
  }
  ok(res, null, 'Spesies dihapus');
});