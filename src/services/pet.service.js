const env = require('../config/env');

const JAM_MS = 3600000;
const MENIT_MS = 60000;
const HARI_MS = 86400000;

const batas = (v) => Math.max(0, Math.min(100, v));

// Stat berkurang sebesar bilangan bulat dari (laju x jam). Contoh: laju 5/jam -> turun 1 tiap 12 menit
const meluruh = (nilai, laju, jam) => batas(nilai - Math.floor(laju * jam));

/**
 * Hitung kondisi hewan pada waktu `sekarang` TANPA menulis ke database (REQ-PET-06).
 * Nilai di database baru berubah saat ada aksi (aktivitas), dengan last_updated ikut diperbarui.
 */
function hitungKondisi(p, sekarang = new Date()) {
  const L = env.decay;
  const sekarangMs = sekarang.getTime();
  const awalMs = new Date(p.last_updated).getTime();
  const akhirTidurMs = p.sleep_until ? new Date(p.sleep_until).getTime() : null;

  let { hunger, happiness, cleanliness, energy } = p;
  let sedangTidur = false;

  if (akhirTidurMs !== null && akhirTidurMs > sekarangMs) {
    // Masih tidur: kenyang, bahagia, bersih tetap meluruh; energi tidak meluruh
    const jam = Math.max(0, sekarangMs - awalMs) / JAM_MS;
    hunger = meluruh(hunger, L.hunger, jam);
    happiness = meluruh(happiness, L.happiness, jam);
    cleanliness = meluruh(cleanliness, L.cleanliness, jam);
    sedangTidur = true;
  } else if (akhirTidurMs !== null) {
    // Tidur sudah selesai: segmen tidur, lalu segmen sesudahnya
    const tidurMs = Math.max(0, akhirTidurMs - awalMs);
    const jamTidur = tidurMs / JAM_MS;
    hunger = meluruh(hunger, L.hunger, jamTidur);
    happiness = meluruh(happiness, L.happiness, jamTidur);
    cleanliness = meluruh(cleanliness, L.cleanliness, jamTidur);
    energy = batas(energy + Math.floor(tidurMs / MENIT_MS / env.sleepMinutesPerEnergy));

    const jamSesudah = Math.max(0, sekarangMs - akhirTidurMs) / JAM_MS;
    hunger = meluruh(hunger, L.hunger, jamSesudah);
    happiness = meluruh(happiness, L.happiness, jamSesudah);
    cleanliness = meluruh(cleanliness, L.cleanliness, jamSesudah);
    energy = meluruh(energy, L.energy, jamSesudah);
  } else {
    const jam = Math.max(0, sekarangMs - awalMs) / JAM_MS;
    hunger = meluruh(hunger, L.hunger, jam);
    happiness = meluruh(happiness, L.happiness, jam);
    cleanliness = meluruh(cleanliness, L.cleanliness, jam);
    energy = meluruh(energy, L.energy, jam);
  }

  return { hunger, happiness, cleanliness, energy, sedangTidur };
}

/** REQ-PET-07: Senang bila semua stat >= 60; selain itu menurut stat terendah. */
function hitungMood({ hunger, happiness, cleanliness, energy }) {
  if (Math.min(hunger, happiness, cleanliness, energy) >= 60) return 'Senang';
  const kandidat = [['Lapar', hunger], ['Kotor', cleanliness], ['Lelah', energy], ['Sedih', happiness]];
  return kandidat.reduce((a, b) => (b[1] < a[1] ? b : a))[0]; // seri: urutan di atas
}

const xpDibutuhkan = (level) => 100 * level;

function publicPet(row, sekarang = new Date()) {
  const k = hitungKondisi(row, sekarang);
  return {
    id: row.id,
    name: row.name,
    species_id: row.species_id,
    species_name: row.species_name,
    species_image_url: row.species_image_url,
    level: row.level,
    xp: row.xp,
    xp_needed: xpDibutuhkan(row.level),
    hunger: k.hunger,
    happiness: k.happiness,
    cleanliness: k.cleanliness,
    energy: k.energy,
    mood: hitungMood(k),
    sleeping: k.sedangTidur,
    sleep_until: k.sedangTidur ? new Date(row.sleep_until).toISOString() : null,
    age_days: Math.max(0, Math.floor((sekarang.getTime() - new Date(row.adopted_at).getTime()) / HARI_MS)),
    adopted_at: row.adopted_at,
    last_updated: row.last_updated
  };
}

/** Ambil satu hewan milik pengguna beserta nama spesiesnya. null bila bukan miliknya. */
async function ambilHewan(executor, id, userId) {
  const [rows] = await executor.query(
    `SELECT p.*, s.name AS species_name, s.image_url AS species_image_url
     FROM pets p JOIN species s ON s.id = p.species_id
     WHERE p.id = ? AND p.user_id = ?`,
    [id, userId]
  );
  return rows[0] || null;
}

module.exports = { hitungKondisi, hitungMood, xpDibutuhkan, publicPet, ambilHewan };