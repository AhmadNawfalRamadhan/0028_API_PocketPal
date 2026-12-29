const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const { validateInt, collect } = require('../utils/validators');
const { MAKS_JUMLAH_ITEM } = require('../utils/konstanta');

const KATEGORI = ['FOOD', 'TOY', 'HYGIENE', 'SPECIAL'];

const SELECT = `
  SELECT v.id, v.item_id, v.quantity, v.updated_at,
         i.name, i.category, i.description, i.image_url, i.is_active,
         i.effect_hunger, i.effect_happiness, i.effect_cleanliness, i.effect_energy
  FROM inventory_items v JOIN items i ON i.id = v.item_id`;

const publik = (row) => ({ ...row, is_active: !!row.is_active });

function parseId(v) {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : null;
}

async function ambil(executor, id, userId, kunci = false) {
  const [rows] = await executor.query(
    `${SELECT} WHERE v.id = ? AND v.user_id = ? ${kunci ? 'FOR UPDATE' : ''}`,
    [id, userId]
  );
  return rows[0] ? publik(rows[0]) : null;
}

// GET /api/inventory?q=&category=   REQ-INV-02, 03
exports.list = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const errors = collect([
    ['category', req.query.category === undefined || KATEGORI.includes(req.query.category)
      ? null : 'Pilih FOOD, TOY, HYGIENE, atau SPECIAL']
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const where = ['v.user_id = ?'];
  const nilai = [req.user.id];
  if (q) {
    where.push('i.name LIKE ?');
    nilai.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
  }
  if (req.query.category !== undefined) {
    where.push('i.category = ?');
    nilai.push(req.query.category);
  }
  const [rows] = await pool.query(`${SELECT} WHERE ${where.join(' AND ')} ORDER BY i.name, v.id`, nilai);
  ok(res, rows.map(publik));
});

// PUT /api/inventory/:id   body {quantity}  REQ-INV-04, 05
// Jumlah hanya boleh dikurangi (buang sebagian). Jumlah 0 menghapus entri.
exports.update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const { quantity } = req.body || {};
  const errors = collect([['quantity', validateInt(quantity, { min: 0, max: MAKS_JUMLAH_ITEM, label: 'Jumlah' })]]);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();
    const entri = id && (await ambil(conn, id, req.user.id, true));
    if (!entri) throw new HttpError(404, 'Item tidak ditemukan di inventory');
    if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);
    if (quantity > entri.quantity) {
      throw new HttpError(422, 'Data tidak valid', [
        { field: 'quantity', message: `hanya boleh dikurangi (saat ini ${entri.quantity})` }
      ]);
    }

    if (quantity === 0) {
      await conn.query('DELETE FROM inventory_items WHERE id = ?', [id]);
      await conn.commit();
      return ok(res, null, 'Item dibuang');
    }
    if (quantity < entri.quantity) {
      await conn.query('UPDATE inventory_items SET quantity = ?, updated_at = UTC_TIMESTAMP() WHERE id = ?', [quantity, id]);
    }
    const baru = await ambil(conn, id, req.user.id);
    await conn.commit();
    ok(res, baru, 'Jumlah diperbarui');
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

// DELETE /api/inventory/:id   REQ-INV-05
exports.remove = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const [hasil] = id
    ? await pool.query('DELETE FROM inventory_items WHERE id = ? AND user_id = ?', [id, req.user.id])
    : [{ affectedRows: 0 }];
  if (hasil.affectedRows === 0) throw new HttpError(404, 'Item tidak ditemukan di inventory');
  ok(res, null, 'Item dibuang');
});