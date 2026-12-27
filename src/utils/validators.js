const USERNAME_RE = /^[A-Za-z0-9_]{3,20}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateUsername(v) {
  if (typeof v !== 'string' || !USERNAME_RE.test(v.trim())) {
    return '3 sampai 20 karakter: huruf, angka, atau underscore';
  }
  return null;
}

function validateEmail(v) {
  if (typeof v !== 'string') return 'Format email tidak valid';
  const e = v.trim();
  if (e.length > 120) return 'Email maksimal 120 karakter';
  return EMAIL_RE.test(e) ? null : 'Format email tidak valid';
}

// Sama dengan aplikasi: huruf dan angka Unicode (isLetter/isDigit), tanpa batas atas panjang
function validatePassword(v) {
  if (typeof v !== 'string' || v.length < 8 || !/\p{L}/u.test(v) || !/\p{Nd}/u.test(v)) {
    return 'Minimal 8 karakter, mengandung huruf dan angka';
  }
  return null;
}

function validateInt(v, { min, max, label }) {
  if (typeof v !== 'number' || !Number.isInteger(v) || v < min || v > max) {
    return `${label} harus bilangan bulat ${min} sampai ${max}`;
  }
  return null;
}

function validateText(v, { min = 0, max, label }) {
  if (typeof v !== 'string') return `${label} harus berupa teks`;
  const len = v.trim().length;
  if (len < min || len > max) {
    return min > 0 ? `${label} ${min} sampai ${max} karakter` : `${label} maksimal ${max} karakter`;
  }
  return null;
}

// Boleh kosong. Bila diisi harus URL http(s) maksimal 255 karakter
function validateUrlOpsional(v, label) {
  if (v === null || v === '') return null;
  if (typeof v !== 'string' || v.length > 255 || !/^https?:\/\//i.test(v)) {
    return `${label} harus berupa URL http(s) maksimal 255 karakter`;
  }
  return null;
}

/** pairs: [[field, pesanError|null], ...] -> [{field, message}] */
function collect(pairs) {
  return pairs.filter(([, msg]) => msg).map(([field, message]) => ({ field, message }));
}

module.exports = {
  validateUsername, validateEmail, validatePassword,
  validateInt, validateText, validateUrlOpsional, collect
};