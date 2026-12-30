const pool = require('../config/db');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const { HttpError } = require('../utils/httpError');
const { ok } = require('../utils/response');
const { validateText, collect } = require('../utils/validators');
const petService = require('../services/pet.service');

const URUTAN = { name: 'p.name', level: 'p.level', adopted_at: 'p.adopted_at' };
const ARAH_AWAL = { name: 'ASC', level: 'DESC', adopted_at: 'DESC' };

const validasiNama = (v) => validateText(v, { min: 2, max: 20, label: 'Nama' });

function parseId(v) {
  const id = Number(v);
  return Number.isInteger(id) && id > 0 ? id : null;
}

// GET /api/pets?q=&species_id=&sort=&order=   REQ-PET-05, 10
exports.list = asyncHandler(async (req, res) => {
  const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
  const sort = req.query.sort === undefined ? 'adopted_at' : String(req.query.sort);
  const arah = req.query.order === undefined ? ARAH_AWAL[sort] : String(req.query.order).toUpperCase();

  const errors = collect([
    ['sort', URUTAN[sort] ? null : 'Pilih name, level, atau adopted_at'],
    ['order', arah === 'ASC' || arah === 'DESC' ? null : 'Pilih asc atau desc'],
    ['species_id',
      req.query.species_id === undefined || parseId(req.query.species_id) ? null : 'Spesies tidak valid']
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const where = ['p.user_id = ?'];
  const nilai = [req.user.id];
  if (q) {
    const like = `%${q.replace(/[\\%_]/g, '\\$&')}%`;
    where.push('(p.name LIKE ? OR s.name LIKE ?)');
    nilai.push(like, like);
  }
  if (req.query.species_id !== undefined) {
    where.push('p.species_id = ?');
    nilai.push(parseId(req.query.species_id));
  }

  // Kolom dan arah berasal dari daftar putih di atas, bukan dari input mentah
  const [rows] = await pool.query(
    `SELECT p.*, s.name AS species_name, s.image_url AS species_image_url
     FROM pets p JOIN species s ON s.id = p.species_id
     WHERE ${where.join(' AND ')}
     ORDER BY ${URUTAN[sort]} ${arah}, p.id ASC`,
    nilai
  );
  const sekarang = new Date();
  ok(res, rows.map((r) => petService.publicPet(r, sekarang)));
});

// GET /api/pets/:id
exports.detail = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const row = id && (await petService.ambilHewan(pool, id, req.user.id));
  if (!row) throw new HttpError(404, 'Hewan tidak ditemukan'); // milik orang lain juga 404 (REQ-AUTHZ-06)
  ok(res, petService.publicPet(row));
});

// POST /api/pets   REQ-PET-01 sampai 04
exports.create = asyncHandler(async (req, res) => {
  const { name, species_id } = req.body || {};
  const errors = collect([
    ['name', validasiNama(name)],
    ['species_id', Number.isInteger(species_id) && species_id > 0 ? null : 'Pilih spesies']
  ]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    // Kunci baris pengguna: dua adopsi bersamaan tidak bisa sama-sama lolos cek koin dan batas
    const [users] = await conn.query('SELECT coins FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    if (!users[0]) throw new HttpError(401, 'Akun tidak ditemukan');

    const [spesies] = await conn.query('SELECT * FROM species WHERE id = ?', [species_id]);
    if (!spesies[0]) {
      throw new HttpError(422, 'Data tidak valid', [{ field: 'species_id', message: 'Spesies tidak ditemukan' }]);
    }
    const sp = spesies[0];

    const [[{ jumlah }]] = await conn.query('SELECT COUNT(*) AS jumlah FROM pets WHERE user_id = ?', [req.user.id]);
    if (jumlah >= env.maxPets) {
      throw new HttpError(409, `Batas maksimal ${env.maxPets} hewan sudah tercapai`);
    }

    const harga = jumlah === 0 ? 0 : sp.adopt_price; // hewan pertama gratis
    if (users[0].coins < harga) {
      throw new HttpError(422, `Koin tidak cukup. Dibutuhkan ${harga}, Anda punya ${users[0].coins}`);
    }

    const [hasil] = await conn.query(
      `INSERT INTO pets (user_id, species_id, name, hunger, happiness, cleanliness, energy)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [req.user.id, sp.id, name.trim(), sp.base_hunger, sp.base_happiness, sp.base_cleanliness, sp.base_energy]
    );
    await conn.query('UPDATE users SET coins = coins - ?, adopt_count = adopt_count + 1 WHERE id = ?', [harga, req.user.id]);
    const pet = await petService.ambilHewan(conn, hasil.insertId, req.user.id);
    await conn.commit();

    ok(res, { ...petService.publicPet(pet), coins_left: users[0].coins - harga }, 'Adopsi berhasil', 201);
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
});

// PUT /api/pets/:id   REQ-PET-08 (foto hanya disimpan lokal di perangkat)
exports.update = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const ada = id && (await petService.ambilHewan(pool, id, req.user.id));
  if (!ada) throw new HttpError(404, 'Hewan tidak ditemukan');

  const { name } = req.body || {};
  const errors = collect([['name', validasiNama(name)]]);
  if (errors.length) throw new HttpError(422, 'Data tidak valid', errors);

  await pool.query('UPDATE pets SET name = ? WHERE id = ? AND user_id = ?', [name.trim(), id, req.user.id]);
  ok(res, petService.publicPet(await petService.ambilHewan(pool, id, req.user.id)), 'Hewan diperbarui');
});

// DELETE /api/pets/:id   REQ-PET-09 (aktivitas ikut terhapus lewat ON DELETE CASCADE)
exports.remove = asyncHandler(async (req, res) => {
  const id = parseId(req.params.id);
  const [hasil] = id
    ? await pool.query('DELETE FROM pets WHERE id = ? AND user_id = ?', [id, req.user.id])
    : [{ affectedRows: 0 }];
  if (hasil.affectedRows === 0) throw new HttpError(404, 'Hewan tidak ditemukan');
  ok(res, null, 'Hewan dilepas');
});