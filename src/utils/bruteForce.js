const MAX_GAGAL = 5;
const JENDELA_MS = 15 * 60 * 1000;
const catatan = new Map(); // kunci -> { jumlah, reset }

/** Mengembalikan sisa detik tunggu bila diblokir, 0 bila boleh mencoba. */
function cek(kunci) {
  const e = catatan.get(kunci);
  if (!e) return 0;
  if (Date.now() > e.reset) {
    catatan.delete(kunci);
    return 0;
  }
  return e.jumlah >= MAX_GAGAL ? Math.ceil((e.reset - Date.now()) / 1000) : 0;
}

function gagal(kunci) {
  const e = catatan.get(kunci);
  if (!e || Date.now() > e.reset) {
    catatan.set(kunci, { jumlah: 1, reset: Date.now() + JENDELA_MS });
  } else {
    e.jumlah += 1;
  }
}

function bersihkan(kunci) {
  catatan.delete(kunci);
}

setInterval(() => {
  const sekarang = Date.now();
  for (const [k, v] of catatan) if (sekarang > v.reset) catatan.delete(k);
}, 10 * 60 * 1000).unref();

module.exports = { cek, gagal, bersihkan };