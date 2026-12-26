const PAKET_AWAL = [
  { nama: 'Roti', jumlah: 3 },       // makanan
  { nama: 'Sabun', jumlah: 2 },      // kebersihan
  { nama: 'Bola Karet', jumlah: 1 }  // mainan
];

async function berikan(conn, userId) {
  for (const p of PAKET_AWAL) {
    const [rows] = await conn.query('SELECT id FROM items WHERE name = ? AND is_active = 1', [p.nama]);
    if (rows[0]) {
      await conn.query(
        `INSERT INTO inventory_items (user_id, item_id, quantity) VALUES (?, ?, ?)
         ON DUPLICATE KEY UPDATE quantity = quantity + VALUES(quantity)`,
        [userId, rows[0].id, p.jumlah]
      );
    }
  }
}

module.exports = { berikan };