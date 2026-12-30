const pool = require('../config/db');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const { validateInt, validateText, collect } = require('../utils/validators');
const petService = require('../services/pet.service');
const aktivitas = require('../services/activity.service');

const JENIS = ['FEED', 'CLEAN', 'SLEEP', 'PLAY'];
const TGL = /^\d{4}-\d{2}-\d{2}$/;

const SELECT = `
  SELECT a.id, a.pet_id, a.type, a.item_id, i.name AS item_name, a.note,
         a.delta_hunger, a.delta_happiness, a.delta_cleanliness, a.delta_energy,
         a.xp_gained, a.created_at
  FROM activities a LEFT JOIN items i ON i.id = a.item_id`;

function parseId(v) {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// Tanggal "YYYY-MM-DD" mencakup seluruh hari itu; format ISO 8601 lengkap dipakai apa adanya.
// JavaScript diam-diam menggeser tanggal mustahil (30 Februari -> 2 Maret), jadi dicek ulang.
const WAKTU_ISO = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?(Z|[+-]\d{2}:\d{2})$/;

function batasTanggal(v, ujung) {
  if (typeof v !== 'string') return null;
  if (TGL.test(v)) {
    const d = new Date(`${v}T00:00:00Z`);
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== v) return null;
    return ujung === 'from'
      ? { sql: 'a.created_at >= ?', nilai: d }
      : { sql: 'a.created_at < ?', nilai: new Date(d.getTime() + 86400000) };
  }
  if (!WAKTU_ISO.test(v)) return null;
  const d = new Date(v);
  if (Number.isNaN(d.getTime())) return null;
  return { sql: ujung === 'from' ? 'a.created_at >= ?' : 'a.created_at <= ?', nilai: d };
}

// POST /api/pets/:id/activities   REQ-ACT-01 sampai 06, 12
exports.create = asyncHandler(async (req, res) => {
  const petId = parseId(req.params.id);
  const { type, item_id, minutes, note } = req.body || {};

  const pairs = [['type', JENIS.includes(type) ? null : 'Pilih FEED, CLEAN, SLEEP, atau PLAY']];
  const idValid = Number.isInteger(item_id) && item_id > 0;
  if (type === 'FEED' || type === 'CLEAN') pairs.push(['item_id', idValid ? null : 'Pilih item']);
  if (type === 'PLAY' && item_id !== undefined && item_id !== null) {
    pairs.push(['item_id', idValid ? null : 'Item tidak valid']);
  }
  if (type === 'SLEEP') {
    pairs.push(['minutes', validateInt(minutes, { min: aktivitas.TIDUR_MIN, max: aktivitas.TIDUR_MAKS, label: 'Durasi' })]);
  }
  if (note !== undefined && note !== null) pairs.push(['note', validateText(note, { max: 140, label: 'Catatan' })]);
  const errors = collect(pairs);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Urutan kunci dibuat sama dengan fitur lain (pengguna -> hewan -> inventory) agar tidak deadlock
    const [users] = await conn.query('SELECT coins FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    if (!users[0]) throw new HttpError(401, 'Akun tidak ditemukan');

    const [pets] = petId
      ? await conn.query('SELECT * FROM pets WHERE id = ? AND user_id = ? FOR UPDATE', [petId, req.user.id])
      : [[]];
    if (!pets[0]) throw new HttpError(404, 'Hewan tidak ditemukan');
    const pet = pets[0];

    const sekarang = new Date(Math.floor(Date.now() / 1000) * 1000);
    const kondisi = petService.hitungKondisi(pet, sekarang);

    if (kondisi.sedangTidur) {
      throw new HttpError(409, type === 'SLEEP'
        ? `${pet.name} sudah tidur`
        : `${pet.name} sedang tidur. Tunggu sampai bangun.`);
    }
    if (type === 'PLAY' && kondisi.energy < aktivitas.ENERGI_MIN_MAIN) {
      throw new HttpError(422,
        `${pet.name} terlalu lelah untuk bermain (energi ${kondisi.energy}, minimal ${aktivitas.ENERGI_MIN_MAIN})`);
    }

    let item = null;
    let baris = null;
    if (type === 'FEED' || type === 'CLEAN' || (type === 'PLAY' && idValid)) {
      const [items] = await conn.query('SELECT * FROM items WHERE id = ?', [item_id]);
      if (!items[0]) {
        throw new HttpError(422, 'Data tidak valid', [{ field: 'item_id', message: 'Item tidak ditemukan' }]);
      }
      item = items[0];
      if (!aktivitas.KATEGORI_ITEM[type].includes(item.category)) {
        throw new HttpError(422, `${item.name} tidak cocok untuk aktivitas ini`);
      }
      const [inv] = await conn.query(
        'SELECT id, quantity FROM inventory_items WHERE user_id = ? AND item_id = ? FOR UPDATE',
        [req.user.id, item.id]
      );
      if (!inv[0] || inv[0].quantity < 1) {
        throw new HttpError(422, `Anda tidak punya ${item.name}. Beli di toko dulu.`);
      }
      baris = inv[0];
    }

    const hasil = aktivitas.hitungAktivitas({ type, kondisi, item, minutes });
    const xpBaru = aktivitas.terapkanXp(pet.level, pet.xp, hasil.xp);

    if (baris) { // jumlah 0 otomatis menghapus entri (REQ-INV-05)
      if (baris.quantity === 1) await conn.query('DELETE FROM inventory_items WHERE id = ?', [baris.id]);
      else await conn.query('UPDATE inventory_items SET quantity = quantity - 1, updated_at = UTC_TIMESTAMP() WHERE id = ?', [baris.id]);
    }

    const akhirTidur = type === 'SLEEP' ? new Date(sekarang.getTime() + minutes * 60000) : null;
    await conn.query(
      `UPDATE pets SET hunger = ?, happiness = ?, cleanliness = ?, energy = ?,
              level = ?, xp = ?, sleep_until = ?, last_updated = ? WHERE id = ?`,
      [hasil.sesudah.hunger, hasil.sesudah.happiness, hasil.sesudah.cleanliness, hasil.sesudah.energy,
        xpBaru.level, xpBaru.xp, akhirTidur, sekarang, pet.id]
    );

    // Bonus koin naik level + penghitung aktivitas (dipakai reward ACTIVITY_COUNT)
    await conn.query(
      'UPDATE users SET coins = coins + ?, activity_count = activity_count + 1 WHERE id = ?',
      [xpBaru.bonusKoin, req.user.id]
    );
    const koin = users[0].coins + xpBaru.bonusKoin;

    const [ins] = await conn.query(
      `INSERT INTO activities
        (pet_id, item_id, type, note, delta_hunger, delta_happiness, delta_cleanliness, delta_energy, xp_gained, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [pet.id, item ? item.id : null, type, typeof note === 'string' && note.trim() ? note.trim() : null,
        hasil.delta.hunger, hasil.delta.happiness, hasil.delta.cleanliness, hasil.delta.energy, hasil.xp, sekarang]
    );

    const petBaru = await petService.ambilHewan(conn, pet.id, req.user.id);
    const [akt] = await conn.query(`${SELECT} WHERE a.id = ?`, [ins.insertId]);
    await conn.commit();

    ok(res, {
      activity: akt[0],
      pet: petService.publicPet(petBaru, sekarang),
      level_up: xpBaru.naikLevel
        ? { old_level: pet.level, new_level: xpBaru.level, bonus_coins: xpBaru.bonusKoin }
        : null,
      coins: koin
    }, 'Aktivitas berhasil', 201);
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

// GET /api/pets/:id/activities?type=&from=&to=&q=&page=&limit=   REQ-ACT-07, 10, REQ-API-07
exports.list = asyncHandler(async (req, res) => {
  const petId = parseId(req.params.id);
  const pet = petId && (await petService.ambilHewan(pool, petId, req.user.id));
  if (!pet) throw new HttpError(404, 'Hewan tidak ditemukan');

  const { type, from, to } = req.query;
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 20));

  const bFrom = from === undefined ? null : batasTanggal(from, 'from');
  const bTo = to === undefined ? null : batasTanggal(to, 'to');
  const errors = collect([
    ['type', type === undefined || JENIS.includes(type) ? null : 'Pilih FEED, CLEAN, SLEEP, atau PLAY'],
    ['from', from === undefined || bFrom ? null : 'Gunakan format YYYY-MM-DD atau ISO 8601'],
    ['to', to === undefined || bTo ? null : 'Gunakan format YYYY-MM-DD atau ISO 8601']
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const where = ['a.pet_id = ?'];
  const nilai = [petId];
  if (type !== undefined) { where.push('a.type = ?'); nilai.push(type); }
  if (bFrom) { where.push(bFrom.sql); nilai.push(bFrom.nilai); }
  if (bTo) { where.push(bTo.sql); nilai.push(bTo.nilai); }
  if (q) {
    where.push('a.note LIKE ?');
    nilai.push(`%${q.replace(/[\\%_]/g, '\\$&')}%`);
  }

  const [[{ total }]] = await pool.query(`SELECT COUNT(*) AS total FROM activities a WHERE ${where.join(' AND ')}`, nilai);
  const [rows] = await pool.query(
    `${SELECT} WHERE ${where.join(' AND ')} ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`,
    [...nilai, limit, (page - 1) * limit]
  );
  ok(res, rows, null, 200, { page, limit, total, total_pages: Math.ceil(total / limit) });
});

async function ambilMilikSendiri(id, userId) {
  const [rows] = await pool.query(
    `${SELECT} JOIN pets p ON p.id = a.pet_id WHERE a.id = ? AND p.user_id = ?`,
    [id, userId]
  );
  return rows[0] || null;
}

// PUT /api/activities/:id   body {note}   REQ-ACT-08 (stat dan XP tidak berubah)
exports.update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const ada = id && (await ambilMilikSendiri(id, req.user.id));
  if (!ada) throw new HttpError(404, 'Aktivitas tidak ditemukan');

  const { note } = req.body || {};
  const errors = collect([
    ['note', note === null ? null : validateText(note, { max: 140, label: 'Catatan' })]
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const baru = typeof note === 'string' && note.trim() ? note.trim() : null;
  await pool.query('UPDATE activities SET note = ? WHERE id = ?', [baru, id]);
  ok(res, await ambilMilikSendiri(id, req.user.id), 'Catatan diperbarui');
});

// DELETE /api/activities/:id   REQ-ACT-09 (tidak mengembalikan stat atau XP)
exports.remove = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const ada = id && (await ambilMilikSendiri(id, req.user.id));
  if (!ada) throw new HttpError(404, 'Aktivitas tidak ditemukan');
  await pool.query('DELETE FROM activities WHERE id = ?', [id]);
  ok(res, null, 'Entri jurnal dihapus');
});