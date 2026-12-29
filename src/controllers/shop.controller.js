const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const { validateInt, collect } = require('../utils/validators');
const { MAKS_JUMLAH_ITEM, MAKS_BELI } = require('../utils/konstanta');

// POST /api/shop/purchase   REQ-SHOP-03, REQ-INV-01
exports.purchase = asyncHandler(async (req, res) => {
  const { item_id, quantity } = req.body || {};
  const errors = collect([
    ['item_id', Number.isInteger(item_id) && item_id > 0 ? null : 'Pilih item'],
    ['quantity', validateInt(quantity, { min: 1, max: MAKS_BELI, label: 'Jumlah' })]
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Kunci baris pengguna: pembelian bersamaan tidak bisa sama-sama lolos cek koin
    const [users] = await conn.query('SELECT coins FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    if (!users[0]) throw new HttpError(401, 'Akun tidak ditemukan');

    const [items] = await conn.query('SELECT * FROM items WHERE id = ? AND is_active = 1', [item_id]);
    if (!items[0]) throw new HttpError(404, 'Item tidak ditemukan atau tidak dijual');
    const item = items[0];

    const total = item.price * quantity;
    if (users[0].coins < total) {
      throw new HttpError(422, `Koin tidak cukup. Dibutuhkan ${total}, Anda punya ${users[0].coins}`);
    }

    const [ada] = await conn.query(
      'SELECT quantity FROM inventory_items WHERE user_id = ? AND item_id = ? FOR UPDATE',
      [req.user.id, item.id]
    );
    const jumlahBaru = (ada[0] ? ada[0].quantity : 0) + quantity;
    if (jumlahBaru > MAKS_JUMLAH_ITEM) {
      throw new HttpError(422, `Jumlah ${item.name} di inventory maksimal ${MAKS_JUMLAH_ITEM}`);
    }

    await conn.query(
      `INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE quantity = VALUES(quantity), updated_at = UTC_TIMESTAMP()`,
      [req.user.id, item.id, jumlahBaru]
    );
    if (total > 0) await conn.query('UPDATE users SET coins = coins - ? WHERE id = ?', [total, req.user.id]);
    await conn.commit();

    ok(res, {
      item_id: item.id,
      name: item.name,
      quantity_bought: quantity,
      total_price: total,
      quantity_in_inventory: jumlahBaru,
      coins_left: users[0].coins - total
    }, 'Pembelian berhasil', 201);
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});