const env = require('./src/config/env');
const pool = require('./src/config/db');
const app = require('./src/app');

async function main() {
  try {
    await pool.query('SELECT 1');
  } catch (e) {
    console.error('Gagal terhubung ke database:', e.message);
    console.error('Periksa: MySQL menyala, nilai DB_* di .env, dan sudah menjalankan "npm run db:setup".');
    process.exit(1);
  }

  // 0.0.0.0 supaya emulator (10.0.2.2) dan HP asli di jaringan yang sama bisa menjangkau
  app.listen(env.port, '0.0.0.0', () => {
    console.log(`PocketPal API berjalan di http://localhost:${env.port}/api`);
  });

  // Bersihkan refresh token yang sudah lama kedaluwarsa, tiap jam
  const bersihkan = () =>
    pool
      .query('DELETE FROM refresh_tokens WHERE expires_at < DATE_SUB(UTC_TIMESTAMP(), INTERVAL 1 DAY)')
      .catch(() => {});
  bersihkan();
  setInterval(bersihkan, 60 * 60 * 1000).unref();
}

main();