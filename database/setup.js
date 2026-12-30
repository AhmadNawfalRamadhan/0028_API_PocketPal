const fs = require('fs');
const path = require('path');
const mysql = require('mysql2/promise');
const env = require('../src/config/env');
const seed = require('./seed-data');
const { hashPassword } = require('../src/utils/password');
const { validatePassword, validateEmail, validateUsername } = require('../src/utils/validators');

async function main() {
  const conn = await mysql.createConnection({
    host: env.db.host,
    port: env.db.port,
    user: env.db.user,
    password: env.db.password,
    multipleStatements: true,
    timezone: 'Z'
  });

  const dbName = conn.escapeId(env.db.database);
  await conn.query(
    `CREATE DATABASE IF NOT EXISTS ${dbName} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`
  );
  await conn.query(`USE ${dbName}`);
  await conn.query(fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8'));
  console.log('Skema database siap.');

  // Migrasi: penghitung untuk reward ADOPT_COUNT dan ACTIVITY_COUNT (aman dijalankan berulang)
  const [kol] = await conn.query(
    "SELECT COUNT(*) AS c FROM information_schema.columns WHERE table_schema = ? AND table_name = 'users' AND column_name = 'adopt_count'",
    [env.db.database]
  );
  if (kol[0].c === 0) {
    await conn.query('ALTER TABLE users ADD COLUMN adopt_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER coins, ADD COLUMN activity_count INT UNSIGNED NOT NULL DEFAULT 0 AFTER adopt_count');
    await conn.query(`UPDATE users u SET
       u.adopt_count = (SELECT COUNT(*) FROM pets p WHERE p.user_id = u.id),
       u.activity_count = (SELECT COUNT(*) FROM activities a JOIN pets p ON p.id = a.pet_id WHERE p.user_id = u.id)`);
    console.log('Migrasi: kolom adopt_count dan activity_count ditambahkan.');
  }

  // Spesies, item, reward (INSERT IGNORE: aman bila dijalankan lagi)
  for (const s of seed.species) {
    await conn.query(
      `INSERT IGNORE INTO species
        (name, description, adopt_price, base_hunger, base_happiness, base_cleanliness, base_energy)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [s.name, s.description, s.adopt_price, s.hunger, s.happiness, s.cleanliness, s.energy]
    );
  }
  for (const i of seed.items) {
    await conn.query(
      `INSERT IGNORE INTO items
        (name, category, price, description, effect_hunger, effect_happiness, effect_cleanliness, effect_energy)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      i
    );
  }
  for (const [name, desc, type, value, coins, itemName, qty] of seed.rewards) {
    let itemId = null;
    if (itemName) {
      const [rows] = await conn.query('SELECT id FROM items WHERE name = ?', [itemName]);
      itemId = rows[0] ? rows[0].id : null;
    }
    await conn.query(
      `INSERT IGNORE INTO rewards
        (name, description, condition_type, condition_value, reward_coins, reward_item_id, reward_item_qty)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name, desc, type, value, coins, itemId, qty]
    );
  }
  console.log('Data awal spesies, item, dan reward siap.');

  // Akun Admin awal (REQ-AUTHZ-07): hanya dibuat bila belum ada Admin
  const [admins] = await conn.query("SELECT id FROM users WHERE role = 'ADMIN' LIMIT 1");
  if (admins.length === 0) {
    const a = env.admin;
    const problem =
      validateUsername(a.username) || validateEmail(a.email) || validatePassword(a.password);
    if (problem) throw new Error(`Konfigurasi ADMIN_* di .env tidak valid: ${problem}`);
    const hash = await hashPassword(a.password);
    await conn.query(
      "INSERT INTO users (username, email, password_hash, role, coins) VALUES (?, ?, ?, 'ADMIN', 1000)",
      [a.username, a.email.toLowerCase(), hash]
    );
    console.log(`Akun Admin dibuat: ${a.email} / ${a.username}`);
  } else {
    console.log('Akun Admin sudah ada, dilewati.');
  }

  await conn.end();
  console.log('Selesai.');
}

main().catch((e) => {
  console.error('db:setup gagal:', e.message);
  process.exit(1);
});