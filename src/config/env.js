require('dotenv').config();

const angka = (v, awal) =>
  v !== undefined && v !== '' && !Number.isNaN(Number(v)) ? Number(v) : awal;

for (const k of ['JWT_SECRET', 'DB_NAME']) {
  if (!process.env[k]) {
    console.error(`Variabel ${k} belum diisi di file .env`);
    process.exit(1);
  }
}
if (process.env.JWT_SECRET.length < 32) {
  console.warn('PERINGATAN: JWT_SECRET sebaiknya minimal 32 karakter.');
}

module.exports = {
  port: Number(process.env.PORT) || 3000,
  db: {
    host: process.env.DB_HOST || 'localhost',
    port: Number(process.env.DB_PORT) || 3306,
    user: process.env.DB_USER || 'root',
    password: process.env.DB_PASSWORD || '',
    database: process.env.DB_NAME
  },
  jwtSecret: process.env.JWT_SECRET,
  accessTtl: process.env.ACCESS_TTL || '15m',            // REQ-AUTH-04
  refreshTtlDays: Number(process.env.REFRESH_TTL_DAYS) || 7,
  bcryptCost: Math.max(10, Number(process.env.BCRYPT_COST) || 10), // REQ-AUTH-02: minimal 10

  // Aturan permainan (nilai awal, bisa diseimbangkan lewat .env: ISS-01)
  decay: {                                                // pengurangan stat per jam (REQ-PET-06)
    hunger: angka(process.env.DECAY_HUNGER, 5),
    happiness: angka(process.env.DECAY_HAPPINESS, 3),
    cleanliness: angka(process.env.DECAY_CLEANLINESS, 2),
    energy: angka(process.env.DECAY_ENERGY, 2)
  },
  sleepMinutesPerEnergy: angka(process.env.SLEEP_MINUTES_PER_ENERGY, 2), // +1 energi per 2 menit tidur
  maxPets: angka(process.env.MAX_PETS, 5),                               // REQ-PET-02

  admin: {
    username: process.env.ADMIN_USERNAME || 'admin',
    email: process.env.ADMIN_EMAIL || 'admin@pocketpal.local',
    password: process.env.ADMIN_PASSWORD || 'Admin12345'
  }
};