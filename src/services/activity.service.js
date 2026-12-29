const env = require('../config/env');
const { xpDibutuhkan } = require('./pet.service');

const batas = (v) => Math.max(0, Math.min(100, v));

// Aturan awal (nilai bisa diseimbangkan: ISS-01)
const XP = { FEED: 5, CLEAN: 5, SLEEP: 3, PLAY: 10 };
const TIDUR_MIN = 15;
const TIDUR_MAKS = 240;
const ENERGI_MIN_MAIN = 20;
const EFEK_MAIN = { energy: -15, happiness: 15, hunger: -5 };
const BONUS_KOIN_PER_LEVEL = 20;

// Kategori item yang boleh dipakai tiap aktivitas. Item SPECIAL boleh untuk semua aktivitas ber-item.
const KATEGORI_ITEM = {
  FEED: ['FOOD', 'SPECIAL'],
  CLEAN: ['HYGIENE', 'SPECIAL'],
  PLAY: ['TOY', 'SPECIAL']
};

/**
 * Hitung hasil satu aktivitas dari kondisi hewan saat ini (fungsi murni, tanpa database).
 * Seluruh efek item diterapkan; PLAY menambah efek dasar bermain.
 */
function hitungAktivitas({ type, kondisi, item, minutes }) {
  const efek = { hunger: 0, happiness: 0, cleanliness: 0, energy: 0 };
  if (item) {
    efek.hunger += item.effect_hunger;
    efek.happiness += item.effect_happiness;
    efek.cleanliness += item.effect_cleanliness;
    efek.energy += item.effect_energy;
  }
  if (type === 'PLAY') {
    efek.energy += EFEK_MAIN.energy;
    efek.happiness += EFEK_MAIN.happiness;
    efek.hunger += EFEK_MAIN.hunger;
  }

  const sebelum = {
    hunger: kondisi.hunger, happiness: kondisi.happiness,
    cleanliness: kondisi.cleanliness, energy: kondisi.energy
  };
  const sesudah = {
    hunger: batas(sebelum.hunger + efek.hunger),
    happiness: batas(sebelum.happiness + efek.happiness),
    cleanliness: batas(sebelum.cleanliness + efek.cleanliness),
    energy: batas(sebelum.energy + efek.energy)
  };
  const delta = {
    hunger: sesudah.hunger - sebelum.hunger,
    happiness: sesudah.happiness - sebelum.happiness,
    cleanliness: sesudah.cleanliness - sebelum.cleanliness,
    energy: sesudah.energy - sebelum.energy
  };

  if (type === 'SLEEP') {
    // Energi baru bertambah saat bangun (dihitung di pet.service). Yang dicatat: perkiraan tambahannya.
    delta.energy = Math.min(Math.floor(minutes / env.sleepMinutesPerEnergy), 100 - sebelum.energy);
  }
  return { sesudah, delta, xp: XP[type] };
}

/** Tambah XP. Saat XP mencapai ambang level, XP dikurangi ambang dan level naik (REQ-ACT-06). */
function terapkanXp(level, xp, tambahan) {
  let l = level;
  let x = xp + tambahan;
  let bonusKoin = 0;
  while (x >= xpDibutuhkan(l)) {
    x -= xpDibutuhkan(l);
    l += 1;
    bonusKoin += l * BONUS_KOIN_PER_LEVEL; // level baru x 20
  }
  return { level: l, xp: x, bonusKoin, naikLevel: l > level };
}

module.exports = {
  XP, TIDUR_MIN, TIDUR_MAKS, ENERGI_MIN_MAIN, KATEGORI_ITEM,
  hitungAktivitas, terapkanXp
};